import asyncHandler from '../middleware/asyncHandler.js';
import AppError from '../utils/AppError.js';
import Destination from '../models/Destination.model.js';
import Review from '../models/Review.model.js';

// GET /api/destinations/:id/reviews
export const getDestinationReviews = asyncHandler(async (req, res) => {
  const destination = await Destination.findById(req.params.id);
  if (!destination) throw new AppError('Destination not found', 404);

  const reviews = await Review.find({ destinationId: req.params.id }).sort({ createdAt: -1 });
  const totalReviews = reviews.length;
  const averageRating = totalReviews
    ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / totalReviews) * 10) / 10
    : 0;

  res.status(200).json({
    status: 'success',
    data: { reviews, averageRating, totalReviews },
  });
});

// POST /api/destinations/:id/reviews
export const upsertReview = asyncHandler(async (req, res) => {
  const { rating, comment } = req.body || {};

  if (typeof rating !== 'number' || !Number.isFinite(rating) || rating < 1 || rating > 5) {
    throw new AppError('Rating must be a number between 1 and 5', 400);
  }

  if (typeof comment !== 'string' || comment.trim().length === 0 || comment.trim().length > 600) {
    throw new AppError('Comment must be a non-empty string up to 600 characters', 400);
  }

  const destination = await Destination.findById(req.params.id);
  if (!destination) throw new AppError('Destination not found', 404);

  const trimmedComment = comment.trim();
  const existing = await Review.findOne({
    destinationId: req.params.id,
    userId: req.user._id,
  });

  if (existing) {
    existing.rating = rating;
    existing.comment = trimmedComment;
    existing.userName = req.user.name;
    await existing.save();
    return res.status(200).json({ status: 'success', data: existing });
  }

  const review = await Review.create({
    destinationId: req.params.id,
    userId: req.user._id,
    userName: req.user.name,
    rating,
    comment: trimmedComment,
  });

  res.status(201).json({ status: 'success', data: review });
});

// DELETE /api/destinations/:id/reviews/:reviewId
export const deleteReview = asyncHandler(async (req, res) => {
  const review = await Review.findOne({
    _id: req.params.reviewId,
    destinationId: req.params.id,
  });
  if (!review) throw new AppError('Review not found', 404);

  if (String(review.userId) !== String(req.user._id) && req.user.role !== 'admin') {
    throw new AppError('Not authorized to delete this review', 403);
  }

  await review.deleteOne();
  res.status(200).json({ status: 'success', message: 'Review deleted' });
});
