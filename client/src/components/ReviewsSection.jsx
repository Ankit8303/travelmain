import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { apiFetchReviews, apiSubmitReview, apiDeleteReview } from '../api/reviewsApi';

function normalizeReviewsPayload(res) {
  const payload = res?.data && !Array.isArray(res.data) ? res.data : res;
  const reviews = Array.isArray(payload?.reviews)
    ? payload.reviews
    : Array.isArray(payload)
      ? payload
      : [];
  const totalReviews =
    typeof payload?.totalReviews === 'number' ? payload.totalReviews : reviews.length;
  const computedAvg =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / reviews.length
      : 0;
  const averageRating =
    typeof payload?.averageRating === 'number' ? payload.averageRating : computedAvg;

  return { reviews, averageRating, totalReviews };
}

function getInitials(name) {
  if (!name || typeof name !== 'string') return 'TR';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'TR';
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function StarIcon({ filled, className = 'w-4 h-4' }) {
  return (
    <svg
      className={`${className} ${filled ? 'text-amber-400' : 'text-gray-200'}`}
      fill="currentColor"
      viewBox="0 0 20 20"
      aria-hidden="true"
    >
      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
    </svg>
  );
}

export default function ReviewsSection({ destinationId }) {
  const { user } = useSelector((state) => state.auth);
  const location = useLocation();

  const [reviewState, setReviewState] = useState({
    destId: null,
    reviews: [],
    averageRating: 0,
    totalReviews: 0,
    error: null,
  });

  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    if (!destinationId) return;
    let cancelled = false;

    apiFetchReviews(destinationId)
      .then((res) => {
        if (cancelled) return;
        const normalized = normalizeReviewsPayload(res);
        setReviewState({
          destId: destinationId,
          ...normalized,
          error: null,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setReviewState({
          destId: destinationId,
          reviews: [],
          averageRating: 0,
          totalReviews: 0,
          error: err.response?.data?.message || 'Failed to load reviews.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [destinationId]);

  if (!destinationId) return null;

  const isLoading = reviewState.destId !== destinationId;
  const { reviews, averageRating, totalReviews, error } = reviewState;
  const activeRating = hoverRating || rating;

  const refreshReviews = async () => {
    const res = await apiFetchReviews(destinationId);
    const normalized = normalizeReviewsPayload(res);
    setReviewState({
      destId: destinationId,
      ...normalized,
      error: null,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError(null);

    const trimmed = comment.trim();
    if (!trimmed) {
      setSubmitError('Please write a comment before submitting your review.');
      return;
    }

    setSubmitting(true);
    try {
      await apiSubmitReview(destinationId, { rating, comment: trimmed });
      setComment('');
      setRating(5);
      await refreshReviews();
    } catch (err) {
      setSubmitError(err.response?.data?.message || 'Failed to submit review.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (reviewId) => {
    const prevState = reviewState;
    const remaining = reviews.filter((r) => String(r._id) !== String(reviewId));
    const nextTotal = remaining.length;
    const nextAvg =
      nextTotal > 0
        ? remaining.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / nextTotal
        : 0;

    setDeletingId(reviewId);
    setReviewState({
      destId: destinationId,
      reviews: remaining,
      averageRating: nextAvg,
      totalReviews: nextTotal,
      error: null,
    });

    try {
      await apiDeleteReview(destinationId, reviewId);
      await refreshReviews();
    } catch (err) {
      setReviewState({
        ...prevState,
        error: err.response?.data?.message || 'Failed to delete review.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const loginRedirect = `/login?redirect=${encodeURIComponent(location.pathname + location.search)}`;

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mt-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-2.5">
          <span className="text-lg">💬</span>
          <h3 className="text-lg font-bold text-[#0F172A]">Traveler Reviews</h3>
        </div>
        {!isLoading && (
          <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold px-3 py-1.5 rounded-full">
            <span>{totalReviews > 0 ? Number(averageRating).toFixed(1) : '0.0'}</span>
            <span aria-hidden="true">★</span>
            <span>·</span>
            <span>
              {totalReviews} {totalReviews === 1 ? 'review' : 'reviews'}
            </span>
          </div>
        )}
      </div>

      {/* Review composer / Sign in prompt */}
      {user ? (
        <form onSubmit={handleSubmit} className="no-print bg-[#F8FAFC] border border-gray-100 rounded-xl p-4 mb-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="text-sm font-semibold text-[#0F172A]">Leave a review</span>
            <div className="flex items-center gap-1" role="radiogroup" aria-label="Star rating">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  aria-label={`Rate ${star} out of 5 stars`}
                  aria-checked={rating === star}
                  role="radio"
                  className="p-0.5 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-transform hover:scale-110"
                >
                  <StarIcon filled={star <= activeRating} className="w-5 h-5" />
                </button>
              ))}
              <span className="text-xs font-semibold text-gray-500 ml-1.5">
                {rating}/5
              </span>
            </div>
          </div>

          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share your experience, tips, or favorite spots..."
            rows={3}
            maxLength={1000}
            className="w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
          />

          {submitError && (
            <p className="text-xs text-red-600 mt-2">{submitError}</p>
          )}

          <div className="flex items-center justify-between mt-3">
            <span className="text-xs text-gray-400">
              Posting as <strong className="text-gray-600">{user.name}</strong>
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors"
            >
              {submitting ? 'Submitting...' : 'Submit Review'}
            </button>
          </div>
        </form>
      ) : (
        <div className="no-print bg-[#F8FAFC] border border-gray-100 rounded-xl p-4 mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-600">
            Have you visited this destination? Share your thoughts with fellow travelers.
          </p>
          <Link
            to={loginRedirect}
            className="inline-flex items-center px-4 py-2 rounded-xl bg-[#4F46E5] hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
          >
            Sign in to leave a review
          </Link>
        </div>
      )}

      {/* Error banner */}
      {error && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-600 text-xs px-4 py-2.5 rounded-xl">
          {error}
        </div>
      )}

      {/* Loading skeleton */}
      {isLoading ? (
        <div className="space-y-3 animate-pulse">
          {[0, 1].map((idx) => (
            <div key={idx} className="bg-gray-50 rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-gray-200 shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 bg-gray-200 rounded w-32" />
                  <div className="h-2.5 bg-gray-100 rounded w-20" />
                </div>
              </div>
              <div className="h-3 bg-gray-200 rounded w-3/4" />
            </div>
          ))}
        </div>
      ) : reviews.length === 0 ? (
        <div className="text-center py-8 bg-gray-50/70 rounded-xl border border-dashed border-gray-200">
          <p className="text-sm text-gray-500">No reviews yet. Be the first to review!</p>
        </div>
      ) : (
        <div className="space-y-3">
          {reviews.map((review) => {
            const reviewUserId = review.userId?._id ?? review.userId ?? review.user?._id;
            const reviewerName =
              review.userName || review.name || review.userId?.name || review.user?.name || 'Traveler';
            const canDelete =
              Boolean(user) &&
              (String(user._id) === String(reviewUserId) || user.role === 'admin');
            const isDeleting = deletingId === review._id;

            return (
              <article
                key={review._id}
                className="bg-[#F8FAFC] border border-gray-100 rounded-xl p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {getInitials(reviewerName)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F172A] truncate">
                        {reviewerName}
                      </p>
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="flex items-center gap-0.5" aria-label={`Rated ${review.rating} out of 5`}>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <StarIcon
                              key={star}
                              filled={star <= Math.round(review.rating || 0)}
                              className="w-3.5 h-3.5"
                            />
                          ))}
                        </div>
                        {review.createdAt && (
                          <span className="text-xs text-gray-400">
                            {formatDate(review.createdAt)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(review._id)}
                      disabled={isDeleting}
                      className="no-print text-xs font-semibold text-red-500 hover:text-red-700 hover:bg-red-50 px-2.5 py-1 rounded-lg transition-colors disabled:opacity-50"
                    >
                      {isDeleting ? 'Deleting...' : 'Delete'}
                    </button>
                  )}
                </div>

                {review.comment && (
                  <p className="text-sm text-gray-600 leading-relaxed mt-3 whitespace-pre-line">
                    {review.comment}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
