import { Router } from 'express';
import protect from '../middleware/protect.js';
import {
  listTrips,
  getTrip,
  createTrip,
  updateTrip,
  deleteTrip,
  swapDay,
} from '../controllers/trip.controller.js';

const router = Router();

router.use(protect);

router.get('/', listTrips);
router.post('/', createTrip);
router.get('/:id', getTrip);
router.put('/:id', updateTrip);
router.delete('/:id', deleteTrip);
router.post('/:id/days/:dayIndex/swap', swapDay);

export default router;
