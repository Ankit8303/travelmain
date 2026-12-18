import * as yup from 'yup';

export const aiRecommendSchema = yup.object({
  location: yup
    .string()
    .trim()
    .min(2, 'Please enter at least 2 characters for a destination or district')
    .required('Destination or place is required'),
  placeContext: yup
    .object({
      name: yup.string().trim().optional(),
      country: yup.string().trim().optional(),
      state: yup.string().trim().optional(),
      district: yup.string().trim().optional(),
      displayName: yup.string().trim().optional(),
      lat: yup.number().optional(),
      lng: yup.number().optional(),
    })
    .nullable()
    .optional()
    .default(undefined),
  budget: yup
    .string()
    .oneOf(['budget', 'mid-range', 'luxury'], 'Budget must be budget, mid-range, or luxury')
    .required('Budget is required'),
  days: yup
    .number()
    .typeError('Days must be a number')
    .min(1, 'Must be at least 1 day')
    .required('Travel length is required'),
  travelStyle: yup
    .string()
    .trim()
    .required('Travel style is required'),
  interests: yup
    .array()
    .of(yup.string().trim())
    .min(1, 'Select at least one interest')
    .required('Interests are required'),
});
