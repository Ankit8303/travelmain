import axios from 'axios';

const API = axios.create({
  baseURL: `${import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000'}/api/trips`,
  withCredentials: true,
});

export const apiFetchTrips = async () => {
  const response = await API.get('/');
  return response.data;
};

export const apiFetchTrip = async (id) => {
  const response = await API.get(`/${id}`);
  return response.data;
};

export const apiCreateTrip = async (data) => {
  const response = await API.post('/', data);
  return response.data;
};

export const apiUpdateTrip = async (id, data) => {
  const response = await API.put(`/${id}`, data);
  return response.data;
};

export const apiDeleteTrip = async (id) => {
  const response = await API.delete(`/${id}`);
  return response.data;
};

export const apiSwapTripDay = async (id, dayIndex) => {
  const response = await API.post(`/${id}/days/${dayIndex}/swap`);
  return response.data;
};
