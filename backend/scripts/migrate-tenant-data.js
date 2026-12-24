import mongoose from "mongoose";
import { env } from "../config/env.js";

const confirmed = env.confirmTenantMigration === "YES";
if (!confirmed) {
  throw new Error(
    "Set CONFIRM_TENANT_MIGRATION=YES after taking a database backup.",
  );
}
if (!env.mongoUri) {
  throw new Error("MONGO_URI must be configured");
}

const idString = (value) => {
  if (!value) return null;
  return String(value._id || value);
};

const normalizeTags = (value) => {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string" || !value.trim()) return [];
  return value.split(",").map((tag) => tag.trim()).filter(Boolean);
};

const resolveTenantOwner = (document, tenantByUser, fallbackOwnerId) => {
  const sourceOwnerId = idString(document.ownerId || document.owner);
  const ownerId =
    (sourceOwnerId && tenantByUser.get(sourceOwnerId)) ||
    (sourceOwnerId && fallbackOwnerId?.equals(sourceOwnerId)
      ? fallbackOwnerId
      : null) ||
    fallbackOwnerId;
  if (!ownerId) {
    throw new Error(
      `Could not resolve a tenant for existing record ${document._id}`,
    );
  }
  return ownerId;
};

const writeInBatches = async (collection, operations) => {
  for (let offset = 0; offset < operations.length; offset += 500) {
    await collection.bulkWrite(operations.slice(offset, offset + 500), {
      ordered: true,
    });
  }
};

try {
  await mongoose.connect(env.mongoUri);
  const database = mongoose.connection.db;
  const usersCollection = database.collection("users");
  const users = await usersCollection.find({}).toArray();
  const owners = users.filter((user) => (user.role || "owner") === "owner");
  const fallbackEmail = env.migrationOwnerEmail?.trim().toLowerCase();
  const fallbackOwner = fallbackEmail
    ? owners.find((owner) => owner.email?.toLowerCase() === fallbackEmail)
    : null;

  if (fallbackEmail && !fallbackOwner) {
    throw new Error("MIGRATION_OWNER_EMAIL must match an existing Owner account");
  }

  const tenantByUser = new Map(
    owners.map((owner) => [idString(owner._id), owner._id]),
  );
  const ownerIds = new Set(owners.map((owner) => idString(owner._id)));
  const userOperations = [];

  for (const user of users) {
    const role = user.role || "owner";
    if (role === "owner") {
      userOperations.push({
        updateOne: {
          filter: { _id: user._id },
          update: { $set: { role: "owner", ownerId: user._id } },
        },
      });
      continue;
    }

    if (role !== "member" && role !== "user") {
      throw new Error(`Unsupported role on user ${user._id}`);
    }
    const existingOwnerId = idString(user.ownerId);
    const tenantOwnerId =
      (existingOwnerId && tenantByUser.get(existingOwnerId)) ||
      (existingOwnerId && ownerIds.has(existingOwnerId)
        ? user.ownerId
        : fallbackOwner?._id);
    if (!tenantOwnerId) {
      throw new Error(
        `User ${user._id} needs an ownerId or MIGRATION_OWNER_EMAIL mapping`,
      );
    }

    tenantByUser.set(idString(user._id), tenantOwnerId);
    userOperations.push({
      updateOne: {
        filter: { _id: user._id },
        update: { $set: { role: "user", ownerId: tenantOwnerId } },
      },
    });
  }

  const leadsCollection = database.collection("leads");
  const leads = await leadsCollection.find({}).toArray();
  const leadOperations = leads.map((lead) => {
    const ownerId = resolveTenantOwner(lead, tenantByUser, fallbackOwner?._id);
    const rawValue = lead.value ?? lead.values ?? 0;
    const value = Number(rawValue);
    if (!Number.isFinite(value) || value < 0) {
      throw new Error(`Lead ${lead._id} has an invalid value`);
    }
    return {
      updateOne: {
        filter: { _id: lead._id },
        update: {
          $set: {
            ownerId,
            createdBy: lead.createdBy || ownerId,
            updatedBy: lead.updatedBy || ownerId,
            value,
            tags: normalizeTags(lead.tags),
            source: lead.source === "Referal" ? "Referral" : lead.source || "Other",
            aiSummary: typeof lead.aiSummary === "string" ? lead.aiSummary : "",
          },
          $unset: { owner: "", values: "" },
        },
      },
    };
  });

  const contactsCollection = database.collection("contacts");
  const contacts = await contactsCollection.find({}).toArray();
  const contactOperations = contacts.map((contact) => {
    const ownerId = resolveTenantOwner(
      contact,
      tenantByUser,
      fallbackOwner?._id,
    );
    return {
      updateOne: {
        filter: { _id: contact._id },
        update: {
          $set: {
            ownerId,
            createdBy: contact.createdBy || ownerId,
            updatedBy: contact.updatedBy || ownerId,
            title:
              (typeof contact.title === "string" && contact.title) ||
              (typeof contact.titles === "string" && contact.titles) ||
              "",
            tags: normalizeTags(contact.tags),
            isFavorite: contact.isFavorite ?? Boolean(contact.favorites),
          },
          $unset: { owner: "", titles: "", favorites: "" },
        },
      },
    };
  });

  await writeInBatches(usersCollection, userOperations);
  await writeInBatches(leadsCollection, leadOperations);
  await writeInBatches(contactsCollection, contactOperations);

  console.log(
    `Tenant migration completed: ${users.length} users, ${leads.length} leads, ${contacts.length} contacts.`,
  );
} finally {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
