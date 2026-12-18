import axios from 'axios';

const API = axios.create({
  baseURL: `${import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000'}/api/destinations`,
  withCredentials: true,
});

export const apiFetchReviews = async (destId) => {
  const response = await API.get(`/${destId}/reviews`);
  return response.data;
};

export const apiSubmitReview = async (destId, data) => {
  const response = await API.post(`/${destId}/reviews`, data);
  return response.data;
};

export const apiDeleteReview = async (destId, reviewId) => {
  const response = await API.delete(`/${destId}/reviews/${reviewId}`);
  return response.data;
};
