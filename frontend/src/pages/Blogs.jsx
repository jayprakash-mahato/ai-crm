import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import DOMPurify from "dompurify";
import {
  Archive,
  BookOpen,
  Check,
  Clock3,
  Eye,
  FilePlus2,
  Pencil,
  Search,
  Send,
  ThumbsDown,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "../components/common/EmptyState";
import { PageHeader } from "../components/common/PageHeader";
import { BlogStatusBadge } from "../components/blogs/BlogStatusBadge";
import { Avatar, Button, Card, Dialog, Field, Input, Select, Skeleton, Textarea } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { shortDate, timeOf } from "../lib/format";
import { blogApi, employeesApi } from "../lib/services";

const STATUS_BY_VIEW = {
  pending: "Pending Review",
  published: "Published",
  drafts: "Draft",
  scheduled: "Scheduled",
  rejected: "Rejected",
  archived: "Archived",
};

const TITLES = {
  all: ["All Posts", "Manage all posts in this workspace."],
  mine: ["My Posts", "Posts you have authored."],
  pending: ["Pending Review", "Posts waiting for Admin review."],
  published: ["Published", "Published posts in your workspace."],
  drafts: ["Drafts", "Posts that are still being prepared."],
  scheduled: ["Scheduled", "Posts scheduled for publishing."],
  rejected: ["Rejected", "Posts returned for revision."],
  archived: ["Archived", "Archived posts in this workspace."],
};
const ACTION_MESSAGES = {
  submit: "Post submitted for review",
  approve: "Post approved",
  reject: "Post rejected",
  publish: "Post published",
  unpublish: "Post unpublished",
  schedule: "Post scheduled",
  cancelSchedule: "Scheduled publishing canceled",
  archive: "Post archived",
  restore: "Post restored as a draft",
  delete: "Post deleted",
};

function BlogRowsSkeleton() {
  return (
    <div className="space-y-3 p-4" aria-label="Loading blog posts">
      {Array.from({ length: 5 }, (_, index) => (
        <Skeleton key={index} className="h-14 w-full" />
      ))}
    </div>
  );
}

export default function Blogs({ view = "all" }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === "owner";
  const [posts, setPosts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [authors, setAuthors] = useState([]);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [authorFilter, setAuthorFilter] = useState("");
  const [sortBy, setSortBy] = useState("updatedAt");
  const [sortOrder, setSortOrder] = useState("desc");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busyPostId, setBusyPostId] = useState("");
  const [reviewPost, setReviewPost] = useState(null);
  const [rejectionPost, setRejectionPost] = useState(null);
  const [reviewComment, setReviewComment] = useState("");

  const [title, subtitle] = TITLES[view] || TITLES.all;
  const fixedStatus = STATUS_BY_VIEW[view];

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearch(searchText.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    let active = true;
    const loadOptions = async () => {
      try {
        const categoryResult = await blogApi.categoriesAll();
        if (active) setCategories(categoryResult.categories);
        if (isAdmin) {
          const employeeResult = await employeesApi.listAll();
          if (active) {
            setAuthors([
              { _id: user._id, name: `${user.name} (Admin)` },
              ...employeeResult.employees,
            ]);
          }
        }
      } catch (error) {
        if (active) toast.error(error.message || "Could not load blog filters");
      }
    };
    void loadOptions();
    return () => {
      active = false;
    };
  }, [isAdmin, user]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await blogApi.list({
        page,
        limit: 10,
        ...(search ? { q: search } : {}),
        ...(fixedStatus ? { status: fixedStatus } : {}),
        ...(!fixedStatus && statusFilter ? { status: statusFilter } : {}),
        ...(categoryFilter ? { category: categoryFilter } : {}),
        ...(view === "mine" && isAdmin
          ? { author: user._id }
          : authorFilter && isAdmin
            ? { author: authorFilter }
            : {}),
        sortBy,
        sortOrder,
      });
      setPosts(response.posts);
      setPages(Math.max(response.pages, 1));
      setTotal(response.total);
      setLoadError("");
    } catch (error) {
      setLoadError(error.message || "Could not load blog posts");
    } finally {
      setLoading(false);
    }
  }, [
    authorFilter,
    categoryFilter,
    fixedStatus,
    isAdmin,
    page,
    search,
    sortBy,
    sortOrder,
    statusFilter,
    user._id,
    view,
  ]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const handleAction = async (action, post, comment) => {
    setBusyPostId(post._id);
    try {
      if (action === "delete" && !window.confirm(`Delete "${post.title}"?`)) {
        return;
      }
      if (action === "reject") {
        await blogApi.reject(post._id, comment.trim());
      } else if (action === "schedule") {
        const defaultTime = new Date(Date.now() + 60 * 60 * 1000);
        defaultTime.setMinutes(
          defaultTime.getMinutes() - defaultTime.getTimezoneOffset(),
        );
        const value = window.prompt(
          "Schedule for (YYYY-MM-DDTHH:mm)",
          defaultTime.toISOString().slice(0, 16),
        );
        if (!value) return;
        await blogApi.schedule(post._id, new Date(value).toISOString());
      } else if (action === "delete") {
        await blogApi.remove(post._id);
      } else {
        await blogApi[action](post._id);
      }
      toast.success(ACTION_MESSAGES[action] || "Post updated");
      if (action === "reject") setRejectionPost(null);
      if (action === "approve" || action === "reject") setReviewPost(null);
      await load();
    } catch (error) {
      toast.error(error.message || "Could not update this post");
    } finally {
      setBusyPostId("");
    }
  };

  const submitRejection = (event) => {
    event.preventDefault();
    if (!rejectionPost || !reviewComment.trim()) return;
    void handleAction("reject", rejectionPost, reviewComment.trim());
  };

  const sanitizedReviewContent = DOMPurify.sanitize(reviewPost?.content || "", {
    USE_PROFILES: { html: true },
    ADD_ATTR: ["data-blog-image"],
  });
  const reviewFeaturedImage =
    reviewPost?.featuredImage && /^https?:\/\//i.test(reviewPost.featuredImage)
      ? reviewPost.featuredImage
      : "";

  const visiblePosts = posts;
  const changeFilter = (setter) => (event) => {
    setter(event.target.value);
    setPage(1);
  };

  const renderActions = (post) => {
    const employeeCanEdit = ["Draft", "Rejected"].includes(post.status);
    const canEdit = isAdmin || employeeCanEdit;
    return (
      <div className="flex flex-wrap justify-end gap-1.5">
        {canEdit && (
          <Button
            size="sm"
            variant="outline"
            aria-label={`Edit ${post.title}`}
            onClick={() => navigate(`/blogs/${post._id}/edit`)}
          >
            <Pencil className="h-3.5 w-3.5" /> Edit
          </Button>
        )}
        {!isAdmin && employeeCanEdit && (
          <Button
            size="sm"
            variant="subtle"
            loading={busyPostId === post._id}
            onClick={() => handleAction("submit", post)}
          >
            <Send className="h-3.5 w-3.5" /> Submit
          </Button>
        )}
        {isAdmin && post.status === "Pending Review" && (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setReviewPost(post)}
            >
              <Eye className="h-3.5 w-3.5" /> Review
            </Button>
            <Button
              size="sm"
              variant="subtle"
              loading={busyPostId === post._id}
              onClick={() => handleAction("approve", post)}
            >
              <Check className="h-3.5 w-3.5" /> Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              loading={busyPostId === post._id}
              onClick={() => {
                setRejectionPost(post);
                setReviewComment("");
              }}
            >
              <ThumbsDown className="h-3.5 w-3.5" /> Return for revision
            </Button>
          </>
        )}
        {isAdmin && ["Approved", "Scheduled"].includes(post.status) && (
          <Button
            size="sm"
            variant="subtle"
            loading={busyPostId === post._id}
            onClick={() => handleAction("publish", post)}
          >
            <Upload className="h-3.5 w-3.5" /> Publish
          </Button>
        )}
        {isAdmin && post.status === "Approved" && (
          <Button
            size="sm"
            variant="outline"
            loading={busyPostId === post._id}
            onClick={() => handleAction("schedule", post)}
          >
            <Clock3 className="h-3.5 w-3.5" /> Schedule
          </Button>
        )}
        {isAdmin && post.status === "Published" && (
          <Button
            size="sm"
            variant="outline"
            loading={busyPostId === post._id}
            onClick={() => handleAction("unpublish", post)}
          >
            <X className="h-3.5 w-3.5" /> Unpublish
          </Button>
        )}
        {isAdmin && post.status === "Scheduled" && (
          <Button
            size="sm"
            variant="outline"
            loading={busyPostId === post._id}
            onClick={() => handleAction("cancelSchedule", post)}
          >
            <X className="h-3.5 w-3.5" /> Cancel schedule
          </Button>
        )}
        {isAdmin && post.status !== "Archived" && (
            <Button
              size="sm"
              variant="ghost"
              loading={busyPostId === post._id}
              onClick={() => handleAction("archive", post)}
            >
              <Archive className="h-3.5 w-3.5" /> Archive
            </Button>
        )}
        {isAdmin && post.status === "Archived" && (
          <Button
            size="sm"
            variant="subtle"
            loading={busyPostId === post._id}
            onClick={() => handleAction("restore", post)}
          >
            <Archive className="h-3.5 w-3.5" /> Restore as draft
          </Button>
        )}
        {(isAdmin || !["Published", "Scheduled"].includes(post.status)) && (
          <Button
            size="sm"
            variant="ghost"
            loading={busyPostId === post._id}
            aria-label={`Delete ${post.title}`}
            onClick={() => handleAction("delete", post)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader title={title} subtitle={subtitle}>
        <Button onClick={() => navigate("/blogs/new")}>
          <FilePlus2 className="h-4 w-4" /> Create Post
        </Button>
      </PageHeader>

      <Card className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-5">
        <Field label="Search posts">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
            <Input
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Search title or description"
              className="pl-9"
              aria-label="Search posts"
            />
          </div>
        </Field>
        {!fixedStatus && (
          <Field label="Status">
            <Select value={statusFilter} onChange={changeFilter(setStatusFilter)}>
              <option value="">All statuses</option>
              {[
                "Draft",
                "Pending Review",
                "Approved",
                "Published",
                "Rejected",
                "Scheduled",
                "Archived",
              ].map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Category">
          <Select value={categoryFilter} onChange={changeFilter(setCategoryFilter)}>
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category._id} value={category._id}>{category.name}</option>
            ))}
          </Select>
        </Field>
        {isAdmin && view !== "mine" && (
          <Field label="Author">
            <Select value={authorFilter} onChange={changeFilter(setAuthorFilter)}>
              <option value="">All authors</option>
              {authors.map((author) => (
                <option key={author._id} value={author._id}>{author.name}</option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Sort by">
          <div className="flex gap-2">
            <Select
              value={sortBy}
              onChange={(event) => {
                setSortBy(event.target.value);
                setPage(1);
              }}
            >
              <option value="updatedAt">Last updated</option>
              <option value="createdAt">Created</option>
              <option value="title">Title</option>
              <option value="status">Status</option>
              <option value="publishedAt">Published date</option>
              <option value="scheduledAt">Scheduled date</option>
            </Select>
            <Select
              aria-label="Sort order"
              value={sortOrder}
              onChange={(event) => {
                setSortOrder(event.target.value);
                setPage(1);
              }}
            >
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </Select>
          </div>
        </Field>
      </Card>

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

      <Card className="overflow-hidden">
        {loading ? (
          <BlogRowsSkeleton />
        ) : visiblePosts.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No blog posts found"
            description={
              search || categoryFilter || statusFilter
                ? "Try changing the search or filters."
                : "Create a post to start building the internal blog."
            }
            action={
              <Button onClick={() => navigate("/blogs/new")}>
                <FilePlus2 className="h-4 w-4" /> Create Post
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-245 text-left text-sm">
                <thead className="bg-surface-muted text-xs uppercase tracking-wide text-ink-soft">
                  <tr>
                    <th scope="col" className="px-5 py-3">Post</th>
                    {isAdmin && <th scope="col" className="px-5 py-3">Author</th>}
                    <th scope="col" className="px-5 py-3">Category</th>
                    <th scope="col" className="px-5 py-3">Status</th>
                    <th scope="col" className="px-5 py-3">Updated</th>
                    <th scope="col" className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visiblePosts.map((post) => (
                    <tr key={post._id} className="align-top hover:bg-surface-muted/50">
                      <td className="max-w-90 px-5 py-4">
                        <p className="font-semibold text-ink">{post.title}</p>
                        <p className="mt-1 line-clamp-2 text-xs text-ink-soft">
                          {post.description || post.content}
                        </p>
                      </td>
                      {isAdmin && (
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            <Avatar name={post.author?.name} src={post.author?.profileImage} size="sm" />
                            <span className="max-w-36 truncate">{post.author?.name || "Unknown"}</span>
                          </div>
                        </td>
                      )}
                      <td className="px-5 py-4 text-ink-soft">{post.category?.name || "—"}</td>
                      <td className="px-5 py-4">
                        <BlogStatusBadge status={post.status} />
                        {post.status === "Scheduled" && post.scheduledAt && (
                          <p className="mt-2 text-xs text-ink-soft">
                            Publish {shortDate(post.scheduledAt)} at {timeOf(post.scheduledAt)}
                          </p>
                        )}
                        {post.status === "Rejected" && post.reviewComment && (
                          <p className="mt-2 max-w-64 whitespace-pre-wrap text-xs text-rose-700">
                            Admin feedback: {post.reviewComment}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-ink-soft">
                        {shortDate(post.updatedAt)}
                      </td>
                      <td className="px-5 py-4">{renderActions(post)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm text-ink-soft">
              <span>{total} posts · Page {page} of {pages}</span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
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
        open={Boolean(reviewPost)}
        onClose={() => setReviewPost(null)}
        title={reviewPost?.title || "Review submitted post"}
        description="Review the complete submission before deciding."
        className="max-w-4xl"
      >
        {reviewPost && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3 text-sm text-ink-soft">
              <span>By {reviewPost.author?.name || "Unknown author"}</span>
              <BlogStatusBadge status={reviewPost.status} />
              <span>{reviewPost.category?.name || "Uncategorized"}</span>
            </div>
            {reviewPost.description && (
              <p className="text-ink-soft">{reviewPost.description}</p>
            )}
            {reviewFeaturedImage && (
              <img
                src={reviewFeaturedImage}
                alt=""
                className="max-h-80 w-full rounded-xl object-cover"
              />
            )}
            <div className="blog-rich-content max-h-[55vh] overflow-y-auto border-y border-line py-5">
              <div
                className="blog-rich-editor"
                dangerouslySetInnerHTML={{ __html: sanitizedReviewContent }}
              />
            </div>
            {reviewPost.statusHistory?.length > 0 && (
              <details>
                <summary className="cursor-pointer text-sm font-medium text-ink">
                  Status history
                </summary>
                <ol className="mt-3 space-y-2">
                  {reviewPost.statusHistory.map((entry) => (
                    <li key={entry._id} className="text-sm text-ink-soft">
                      <span className="font-medium text-ink">{entry.status}</span>
                      {" · "}
                      {shortDate(entry.changedAt)}
                      {entry.comment && (
                        <p className="mt-1 whitespace-pre-wrap">{entry.comment}</p>
                      )}
                    </li>
                  ))}
                </ol>
              </details>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setReviewPost(null)}>
                Close
              </Button>
              <Button
                variant="outline"
                loading={busyPostId === reviewPost._id}
                onClick={() => {
                  setRejectionPost(reviewPost);
                  setReviewComment("");
                  setReviewPost(null);
                }}
              >
                <ThumbsDown className="h-4 w-4" /> Return for revision
              </Button>
              <Button
                loading={busyPostId === reviewPost._id}
                onClick={() => void handleAction("approve", reviewPost)}
              >
                <Check className="h-4 w-4" /> Approve
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog
        open={Boolean(rejectionPost)}
        onClose={() => setRejectionPost(null)}
        title="Return for revision"
        description="Give the author clear feedback. The comment will be visible to them."
      >
        <form onSubmit={submitRejection} className="space-y-4">
          <Field label="Feedback for the author">
            <Textarea
              required
              autoFocus
              maxLength={2000}
              rows={5}
              value={reviewComment}
              onChange={(event) => setReviewComment(event.target.value)}
              placeholder="Explain what needs to change before resubmission."
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRejectionPost(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              loading={busyPostId === rejectionPost?._id}
              disabled={!reviewComment.trim()}
            >
              Return post
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
