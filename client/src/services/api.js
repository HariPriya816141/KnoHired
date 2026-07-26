import axios from "axios";

const api = axios.create({
  baseURL: "https://knohired.onrender.com/api",
});

export default api;