import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Search, Tags, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "../components/common/EmptyState";
import { PageHeader } from "../components/common/PageHeader";
import {
  Button,
  Card,
  Dialog,
  Field,
  Input,
  Select,
  Skeleton,
  Textarea,
} from "../components/ui";
import { blogApi } from "../lib/services";

const EMPTY_FORM = { name: "", slug: "", description: "" };

export default function BlogTaxonomy({ type = "categories" }) {
  const isCategory = type === "categories";
  const singular = isCategory ? "category" : "tag";
  const title = isCategory ? "Categories" : "Tags";
  const [records, setRecords] = useState([]);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [usage, setUsage] = useState("all");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [values, setValues] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await blogApi[type]({
        page,
        limit: 10,
        ...(search ? { q: search } : {}),
        ...(usage !== "all" ? { usage } : {}),
      });
      setRecords(response[type]);
      setPages(Math.max(response.pages, 1));
      setError("");
    } catch (requestError) {
      setError(requestError.message || `Could not load ${title.toLowerCase()}`);
    } finally {
      setLoading(false);
    }
  }, [page, search, title, type, usage]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearch(searchText.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchText]);

  const openForm = (record = null) => {
    setEditing(record);
    setValues(
      record
        ? {
            name: record.name || "",
            slug: record.slug || "",
            description: record.description || "",
          }
        : EMPTY_FORM,
    );
    setDialogOpen(true);
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    const payload = {
      name: values.name.trim(),
      ...(values.slug.trim() ? { slug: values.slug.trim() } : {}),
      description: values.description.trim(),
    };
    try {
      if (editing) {
        await blogApi[isCategory ? "updateCategory" : "updateTag"](
          editing._id,
          payload,
        );
        toast.success(`${singular} updated`);
      } else {
        await blogApi[isCategory ? "createCategory" : "createTag"](payload);
        toast.success(`${singular} created`);
      }
      setDialogOpen(false);
      await load();
    } catch (requestError) {
      toast.error(requestError.message || `Could not save ${singular}`);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (record) => {
    if (!window.confirm(`Delete "${record.name}"?`)) return;
    try {
      await blogApi[isCategory ? "removeCategory" : "removeTag"](record._id);
      toast.success(`${singular} deleted`);
      await load();
    } catch (requestError) {
      toast.error(requestError.message || `Could not delete ${singular}`);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        subtitle={`Organize internal blog posts with workspace ${title.toLowerCase()}.`}
      >
        <Button onClick={() => openForm()}>
          <Plus className="h-4 w-4" /> Add {singular}
        </Button>
      </PageHeader>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
        >
          <span>{error}</span>
          <Button size="sm" variant="outline" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      )}

      <Card className="grid gap-3 p-4 sm:grid-cols-2">
        <Field label={`Search ${title.toLowerCase()}`}>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
            <Input
              value={searchText}
              maxLength={100}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder={`Search ${singular} name, slug, or description`}
              className="pl-9"
              aria-label={`Search ${title.toLowerCase()}`}
            />
          </div>
        </Field>
        <Field label="Post usage">
          <Select
            value={usage}
            onChange={(event) => {
              setUsage(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">All {title.toLowerCase()}</option>
            <option value="used">Used by posts</option>
            <option value="unused">Not used by posts</option>
          </Select>
        </Field>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-4" aria-label={`Loading ${title}`}>
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-12 w-full" />
            ))}
          </div>
        ) : records.length === 0 ? (
          <EmptyState
            icon={Tags}
            title={search || usage !== "all" ? `No matching ${title.toLowerCase()}` : `No ${title.toLowerCase()} yet`}
            description={
              search || usage !== "all"
                ? "Try changing the search or post-usage filter."
                : `Add a ${singular} to make it available when writing posts.`
            }
            action={
              <Button onClick={() => openForm()}>
                <Plus className="h-4 w-4" /> Add {singular}
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-160 text-left text-sm">
                <thead className="bg-surface-muted text-xs uppercase tracking-wide text-ink-soft">
                  <tr>
                    <th scope="col" className="px-5 py-3">Name</th>
                    <th scope="col" className="px-5 py-3">Slug</th>
                    <th scope="col" className="px-5 py-3">Description</th>
                    <th scope="col" className="px-5 py-3 text-right">Posts</th>
                    <th scope="col" className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {records.map((record) => (
                    <tr key={record._id}>
                      <td className="px-5 py-4 font-medium text-ink">{record.name}</td>
                      <td className="px-5 py-4 text-ink-soft">{record.slug}</td>
                      <td className="max-w-sm px-5 py-4 text-ink-soft">
                        <span className="line-clamp-2">{record.description || "—"}</span>
                      </td>
                      <td className="px-5 py-4 text-right tabular-nums text-ink-soft">
                        {record.postCount}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openForm(record)}
                            aria-label={`Edit ${record.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" /> Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={record.postCount > 0}
                            title={
                              record.postCount > 0
                                ? "Remove this taxonomy from its posts before deleting"
                                : `Delete ${record.name}`
                            }
                            onClick={() => void remove(record)}
                            aria-label={`Delete ${record.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm text-ink-soft">
              <span>Page {page} of {pages}</span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= pages}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={`${editing ? "Edit" : "Add"} ${singular}`}
        description={`Changes apply to this workspace's internal blog.`}
      >
        <form onSubmit={save} className="space-y-4">
          <Field label="Name">
            <Input
              required
              maxLength={isCategory ? 120 : 80}
              value={values.name}
              onChange={(event) =>
                setValues((current) => ({ ...current, name: event.target.value }))
              }
            />
          </Field>
          <Field label="Slug (optional)">
            <Input
              maxLength={160}
              value={values.slug}
              onChange={(event) =>
                setValues((current) => ({ ...current, slug: event.target.value }))
              }
            />
          </Field>
          <Field label="Description (optional)">
            <Textarea
              rows={3}
              maxLength={1000}
              value={values.description}
              onChange={(event) =>
                setValues((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? "Save changes" : `Create ${singular}`}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
