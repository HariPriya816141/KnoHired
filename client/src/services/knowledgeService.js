import api from "./api";

export const getKnowledge = () => api.get("/knowledge");

export const queryKnowledge = (params) => api.get("/knowledge", { params });

export const createKnowledge = (data) =>
  api.post("/knowledge", data);

export const updateKnowledge = (id, data) =>
  api.put(`/knowledge/${id}`, data);

export const deleteKnowledge = (id) =>
  api.delete(`/knowledge/${id}`);

export const setKnowledgeFavorite = (id, isFavorite) =>
  api.patch(`/knowledge/${id}/favorite`, { isFavorite });
