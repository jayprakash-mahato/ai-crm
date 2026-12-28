import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import DOMPurify from "dompurify";
import { ArrowLeft, Eye, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BlogRichTextEditor } from "../components/blogs/BlogRichTextEditor";
import { BlogStatusBadge } from "../components/blogs/BlogStatusBadge";
import { PageHeader } from "../components/common/PageHeader";
import { Button, Card, Dialog, Field, Input, Select, Skeleton, Textarea } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { blogApi } from "../lib/services";

const EMPTY_FORM = {
  title: "",
  slug: "",
  description: "",
  content: "",
  featuredImage: "",
  category: "",
  tags: [],
};

const slugify = (value) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 200);

const serializeForm = (form) =>
  JSON.stringify({
    ...form,
    title: form.title.trim(),
    description: form.description.trim(),
    featuredImage: form.featuredImage.trim(),
    tags: [...form.tags].sort(),
  });

const createPayload = (form) => ({
  title: form.title.trim(),
  ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
  description: form.description.trim(),
  content: form.content,
  featuredImage: form.featuredImage.trim(),
  category: form.category,
  tags: form.tags,
});

const isAllowedImageUrl = (value) => {
  if (!value) return true;
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

function getWordCount(text) {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export default function BlogEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === "owner";
  const [postId, setPostId] = useState(id || null);
  const [postStatus, setPostStatus] = useState("Draft");
  const [reviewComment, setReviewComment] = useState("");
  const [values, setValues] = useState(EMPTY_FORM);
  const valuesRef = useRef(values);
  const [categories, setCategories] = useState([]);
  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState("idle");
  const [wordCount, setWordCount] = useState(0);
  const [hasMainContent, setHasMainContent] = useState(false);
  const [errors, setErrors] = useState({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState(serializeForm(EMPTY_FORM));
  const lastAttemptedRef = useRef("");
  const loadedRef = useRef(false);
  const slugTouchedRef = useRef(Boolean(id));
  const saveInFlightRef = useRef(null);

  useEffect(() => {
    valuesRef.current = values;
  }, [values]);

  const load = useCallback(async () => {
    if (id && id === postId && loadedRef.current) return;
    setLoading(true);
    setLoaded(false);
    loadedRef.current = false;
    try {
      const [categoryResult, tagResult, postResult] = await Promise.all([
        blogApi.categoriesAll(),
        blogApi.tagsAll(),
        id ? blogApi.get(id) : Promise.resolve(null),
      ]);
      const post = postResult?.post;
      const initialValues = post
        ? {
            title: post.title || "",
            slug: post.slug || "",
            description: post.description || "",
            content: post.content || "",
            featuredImage: post.featuredImage || "",
            category: post.category?._id || "",
            tags: (post.tags || []).map((tag) => tag._id),
          }
        : EMPTY_FORM;
      setCategories(categoryResult.categories);
      setTags(tagResult.tags);
      setValues(initialValues);
      setPostId(post?._id || null);
      setPostStatus(post?.status || "Draft");
      setReviewComment(post?.reviewComment || "");
      setErrors({});
      setWordCount(
        getWordCount(
          DOMPurify.sanitize(initialValues.content, {
            ALLOWED_TAGS: [],
            ALLOWED_ATTR: [],
          }),
        ),
      );
      setHasMainContent(
        Boolean(initialValues.content.replace(/<[^>]*>/g, "").trim()) ||
          /<img\b|data-blog-image/.test(initialValues.content),
      );
      setSavedSnapshot(serializeForm(initialValues));
      lastAttemptedRef.current = "";
      slugTouchedRef.current = false;
      loadedRef.current = true;
      setLoaded(true);
      setLoadError("");
    } catch (error) {
      setLoadError(error.message || "Could not load the post form");
    } finally {
      setLoading(false);
    }
  }, [id, postId]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const isDirty = useMemo(
    () => loaded && serializeForm(values) !== savedSnapshot,
    [loaded, savedSnapshot, values],
  );
  const contentCanBeSaved =
    values.title.trim().length > 0 &&
    values.category.length > 0 &&
    hasMainContent &&
    (Boolean(values.slug.trim()) || Boolean(slugify(values.title))) &&
    values.content.length <= 200000;
  const autosaveAllowed =
    !postId || postStatus === "Draft" || postStatus === "Rejected";
  const canEditPost =
    isAdmin || !postId || ["Draft", "Rejected"].includes(postStatus);
  const canDeletePost =
    isAdmin || (postId && !["Published", "Scheduled"].includes(postStatus));
  const currentSnapshot = serializeForm(values);

  const saveDraft = useCallback(
    async (manual = false) => {
      if (saveInFlightRef.current) return saveInFlightRef.current;
      const submittedValues = valuesRef.current;
      const submittedSnapshot = serializeForm(submittedValues);
      const payload = createPayload(submittedValues);
      const previousId = postId;

      const operation = (async () => {
        setSaving(true);
        setAutosaveStatus(manual ? "idle" : "saving");
        try {
          const response = previousId
            ? await blogApi.update(previousId, payload)
            : await blogApi.create(payload);
          const post = response.post;
          const canonicalValues = {
            ...submittedValues,
            slug: post.slug || submittedValues.slug,
          };
          setSavedSnapshot(serializeForm(canonicalValues));
          setPostStatus(post.status);
          setReviewComment(post.reviewComment || "");
          setAutosaveStatus("saved");

          if (serializeForm(valuesRef.current) === submittedSnapshot) {
            setValues(canonicalValues);
          }
          if (!previousId && post._id) {
            setPostId(post._id);
            navigate(`/blogs/${post._id}/edit`, { replace: true });
          }
          if (manual) toast.success(previousId ? "Post saved" : "Draft created");
          return post;
        } finally {
          setSaving(false);
        }
      })();
      saveInFlightRef.current = operation;
      try {
        return await operation;
      } finally {
        saveInFlightRef.current = null;
      }
    },
    [navigate, postId],
  );

  useEffect(() => {
    if (
      !loaded ||
      !isDirty ||
      !autosaveAllowed ||
      !contentCanBeSaved ||
      saving ||
      lastAttemptedRef.current === currentSnapshot
    ) {
      return undefined;
    }

    const timer = setTimeout(() => {
      lastAttemptedRef.current = currentSnapshot;
      saveDraft(false).catch((error) => {
        setAutosaveStatus("error");
        toast.error(error.message || "Draft autosave failed. Use Save to retry.");
      });
    }, 1200);
    setAutosaveStatus("pending");
    return () => clearTimeout(timer);
  }, [
    autosaveAllowed,
    contentCanBeSaved,
    currentSnapshot,
    isDirty,
    loaded,
    saveDraft,
    saving,
  ]);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("blog-editor-unsaved-change", {
        detail: { dirty: isDirty },
      }),
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent("blog-editor-unsaved-change", {
          detail: { dirty: false },
        }),
      );
    };
  }, [isDirty]);

  useEffect(() => {
    if (!isDirty) return undefined;
    const warnBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [isDirty]);

  const setField = (field) => (event) => {
    const value = event.target.value;
    setValues((current) => ({
      ...current,
      [field]: value,
      ...(field === "title" && !slugTouchedRef.current
        ? { slug: slugify(value) }
        : {}),
    }));
    setErrors((current) => ({ ...current, [field]: "" }));
  };

  const changeContent = useCallback((content, text) => {
    setValues((current) => ({ ...current, content }));
    setWordCount(getWordCount(text));
    setHasMainContent(Boolean(text.trim()) || /<img\b|data-blog-image/.test(content));
    setErrors((current) => ({ ...current, content: "" }));
  }, []);

  const validate = () => {
    const nextErrors = {};
    if (!values.title.trim()) nextErrors.title = "Title is required";
    if (!values.slug.trim() && !slugify(values.title)) {
      nextErrors.slug = "Add a title that can produce a valid slug";
    }
    if (!values.category) nextErrors.category = "Choose a category";
    if (!hasMainContent) nextErrors.content = "Add some content before saving";
    if (values.slug.trim() && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(values.slug.trim())) {
      nextErrors.slug = "Use letters, numbers, and hyphens only";
    }
    if (!isAllowedImageUrl(values.featuredImage.trim())) {
      nextErrors.featuredImage = "Use a valid http or https image URL";
    }
    if (values.content.length > 200000) {
      nextErrors.content = "Content must be 200,000 characters or fewer";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!validate()) return;
    try {
      await saveDraft(true);
      navigate("/blogs/mine");
    } catch (error) {
      toast.error(error.message || "Could not save this post");
    }
  };

  const deletePost = async () => {
    if (!postId || !window.confirm("Delete this post? This cannot be undone.")) {
      return;
    }
    setDeleting(true);
    try {
      await blogApi.remove(postId);
      toast.success("Post deleted");
      navigate("/blogs/mine");
    } catch (error) {
      toast.error(error.message || "Could not delete this post");
    } finally {
      setDeleting(false);
    }
  };

  const navigateAway = (path) => {
    if (isDirty && !window.confirm("You have unsaved changes. Leave this editor?")) {
      return;
    }
    navigate(path);
  };

  const readingTime = wordCount === 0 ? 0 : Math.ceil(wordCount / 200);
  const previewContent = DOMPurify.sanitize(values.content, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ["data-blog-image"],
  });

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-16 w-2/3" />
        <Skeleton className="h-128 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={postId ? "Edit Post" : "Create Post"}
        subtitle="Format your internal post, preview it, and save it as a draft."
      >
        <Button
          variant="outline"
          onClick={() => navigateAway("/blogs/mine")}
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
      </PageHeader>

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
        >
          <span>{loadError}</span>
          <Button size="sm" variant="outline" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      )}

      {!loadError && (
        <form onSubmit={submit} className="space-y-5">
          {postId && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-4">
              <span className="text-sm font-medium text-ink">Review status</span>
              <BlogStatusBadge status={postStatus} />
              {postStatus === "Pending Review" && (
                <span className="text-sm text-ink-soft">
                  Your post is waiting for Admin review.
                </span>
              )}
              {postStatus === "Approved" && (
                <span className="text-sm text-ink-soft">
                  Approved. An Admin controls publishing.
                </span>
              )}
              {reviewComment && (
                <div className="w-full rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                  <p className="font-semibold">Admin feedback</p>
                  <p className="mt-1 whitespace-pre-wrap">{reviewComment}</p>
                </div>
              )}
            </div>
          )}
          {!canEditPost && (
            <div
              role="alert"
              className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
            >
              This post is read-only for Employees in its current status. Ask an Admin if it needs changes.
            </div>
          )}
          <Card className="space-y-5 p-5 sm:p-7">
            <Field label="Blog title" error={errors.title}>
              <Input
                required
                maxLength={200}
                disabled={!canEditPost}
                value={values.title}
                onChange={setField("title")}
                placeholder="Give your post a clear title"
              />
            </Field>
            <div className="grid gap-5 md:grid-cols-2">
              <Field label="Slug" error={errors.slug}>
                <Input
                  maxLength={200}
                  disabled={!canEditPost}
                  value={values.slug}
                  onChange={(event) => {
                    slugTouchedRef.current = true;
                    setValues((current) => ({
                      ...current,
                      slug: event.target.value,
                    }));
                    setErrors((current) => ({ ...current, slug: "" }));
                  }}
                  placeholder="generated-from-title"
                />
              </Field>
              <Field label="Category" error={errors.category}>
                <Select
                  required
                  disabled={!canEditPost}
                  value={values.category}
                  onChange={setField("category")}
                >
                  <option value="">Choose a category</option>
                  {categories.map((category) => (
                    <option key={category._id} value={category._id}>
                      {category.name}
                    </option>
                  ))}
                </Select>
                {categories.length === 0 && (
                  <p className="mt-1 text-xs text-ink-soft">
                    No categories are available. Ask an Admin to add one.
                  </p>
                )}
              </Field>
            </div>
            <Field label="Description" error={errors.description}>
              <Textarea
                rows={3}
                maxLength={1000}
                disabled={!canEditPost}
                value={values.description}
                onChange={setField("description")}
                placeholder="A short summary for your post"
              />
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm font-medium text-ink">Main content</label>
              <span className="text-xs text-ink-soft" aria-live="polite">
                {wordCount} words · about {readingTime} min read
              </span>
            </div>
            <BlogRichTextEditor
              value={values.content}
              onChange={changeContent}
              disabled={!canEditPost}
            />
            {errors.content && (
              <p role="alert" className="text-xs text-rose-600">{errors.content}</p>
            )}
            <div className="grid gap-5 md:grid-cols-2">
              <Field label="Featured image URL" error={errors.featuredImage}>
                <Input
                  type="url"
                  maxLength={2048}
                  disabled={!canEditPost}
                  value={values.featuredImage}
                  onChange={setField("featuredImage")}
                  placeholder="https://example.com/image.jpg"
                />
              </Field>
              <Field label="Tags">
                <Select
                  multiple
                  disabled={!canEditPost}
                  value={values.tags}
                  onChange={(event) =>
                    setValues((current) => ({
                      ...current,
                      tags: Array.from(
                        event.target.selectedOptions,
                        (option) => option.value,
                      ),
                    }))
                  }
                  className="h-28 py-2"
                >
                  {tags.map((tag) => (
                    <option key={tag._id} value={tag._id}>
                      {tag.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
              <p className="text-sm text-ink-soft" role="status" aria-live="polite">
                {autosaveStatus === "saving"
                  ? "Saving draft..."
                  : autosaveStatus === "pending"
                    ? "Draft autosave shortly..."
                    : autosaveStatus === "saved"
                      ? "Draft saved"
                      : autosaveStatus === "error"
                        ? "Autosave failed; use Save to retry."
                        : autosaveAllowed
                          ? "Draft autosave is on."
                          : "Autosave is only enabled for drafts."}
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                {canDeletePost && (
                  <Button
                    type="button"
                    variant="danger"
                    loading={deleting}
                    onClick={deletePost}
                  >
                    <Trash2 className="h-4 w-4" /> Delete
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPreviewOpen(true)}
                >
                  <Eye className="h-4 w-4" /> Preview
                </Button>
                <Button
                  type="submit"
                  loading={saving}
                  disabled={!canEditPost || !contentCanBeSaved}
                >
                  <Save className="h-4 w-4" />
                  {postId ? "Save changes" : "Save draft"}
                </Button>
              </div>
            </div>
          </Card>
        </form>
      )}

      <Dialog
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Post preview"
        description="Preview as it will appear inside the CRM."
        className="max-w-4xl"
      >
        <article className="space-y-5">
          {values.featuredImage && isAllowedImageUrl(values.featuredImage) && (
            <img
              src={values.featuredImage}
              alt=""
              className="max-h-80 w-full rounded-2xl object-cover"
            />
          )}
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-brand-700">
              {categories.find((category) => category._id === values.category)?.name || "Uncategorized"}
            </p>
            <h2 className="mt-2 text-3xl font-bold text-ink">
              {values.title || "Untitled post"}
            </h2>
            {values.description && (
              <p className="mt-2 text-ink-soft">{values.description}</p>
            )}
            <p className="mt-3 text-xs text-ink-soft">
              {wordCount} words · {readingTime} min read
            </p>
          </div>
          <div className="blog-rich-content max-h-[60vh] overflow-y-auto border-t border-line pt-5">
            <div
              className="blog-rich-editor"
              dangerouslySetInnerHTML={{ __html: previewContent }}
            />
          </div>
        </article>
      </Dialog>
    </div>
  );
}
