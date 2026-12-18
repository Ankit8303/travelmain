import mongoose from 'mongoose';

const tripRestaurantSchema = new mongoose.Schema(
  {
    name: { type: String },
    cuisine: { type: String },
    priceLevel: { type: String },
    rating: { type: Number },
  },
  { _id: false }
);

const tripStaySchema = new mongoose.Schema(
  {
    name: { type: String },
    type: { type: String },
    priceLevel: { type: String },
    rating: { type: Number },
    priceRange: { type: String },
    bookingUrl: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const tripItemSchema = new mongoose.Schema(
  {
    dayIndex: { type: Number, required: true, min: 1 },
    name: { type: String, required: true, trim: true },
    category: { type: String, default: 'Other', trim: true },
    timeSlot: {
      type: String,
      enum: ['Morning', 'Afternoon', 'Evening', 'Full Day'],
      default: 'Full Day',
    },
    description: { type: String, default: '', trim: true },
    notes: { type: String, default: '', trim: true, maxlength: 1000 },
    visited: { type: Boolean, default: false },
    coordinates: {
      lat: { type: Number },
      lng: { type: Number },
    },
    restaurants: [tripRestaurantSchema],
    stays: [tripStaySchema],
  },
  { _id: true }
);

const tripSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    destinationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Destination',
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    destinationName: {
      type: String,
      required: true,
      trim: true,
    },
    country: {
      type: String,
      default: '',
      trim: true,
    },
    heroImage: {
      type: String,
      default: '',
    },
    startDate: {
      type: String,
      default: '',
    },
    days: {
      type: Number,
      default: 5,
      min: 1,
      max: 30,
    },
    travelers: {
      type: Number,
      default: 1,
      min: 1,
      max: 20,
    },
    budget: {
      type: String,
      enum: ['budget', 'mid-range', 'luxury'],
      default: 'mid-range',
    },
    planStyle: {
      type: String,
      default: '',
    },
    coordinates: {
      lat: { type: Number },
      lng: { type: Number },
    },
    items: [tripItemSchema],
  },
  { timestamps: true }
);

const Trip = mongoose.model('Trip', tripSchema);
export default Trip;
