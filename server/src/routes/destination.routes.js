import { Router } from 'express';
import {
  getDestinations,
  getDestinationById,
  getDestinationPlaces,
  getDestinationRestaurants,
  getDestinationStays,
  searchDestinationByName,
  getPlaceRestaurants,
  getPlaceStays,
} from '../controllers/destination.controller.js';
import {
  getDestinationReviews,
  upsertReview,
  deleteReview,
} from '../controllers/review.controller.js';
import protect from '../middleware/protect.js';
import validate from '../middleware/validate.js';
import { destinationQuerySchema } from '../validators/destination.validator.js';

const router = Router();

router.get('/', validate(destinationQuerySchema, 'query'), getDestinations);
router.get('/search', searchDestinationByName); // must be before /:id
router.get('/:id', getDestinationById);
router.get('/:id/places', getDestinationPlaces);
router.get('/:id/restaurants', getDestinationRestaurants);
router.get('/:id/stays', getDestinationStays);
router.get('/:id/places/:placeId/restaurants', getPlaceRestaurants);
router.get('/:id/places/:placeId/stays', getPlaceStays);
router.get('/:id/reviews', getDestinationReviews);
router.post('/:id/reviews', protect, upsertReview);
router.delete('/:id/reviews/:reviewId', protect, deleteReview);

export default router;
