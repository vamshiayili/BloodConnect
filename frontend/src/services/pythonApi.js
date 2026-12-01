import axios from 'axios';

export const PYTHON_API_URL =
  import.meta.env.VITE_PYTHON_API_URL || 'http://localhost:8000';

export const PYTHON_WS_URL =
  import.meta.env.VITE_PYTHON_WS_URL ||
  PYTHON_API_URL.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');

const pythonApi = axios.create({
  baseURL: PYTHON_API_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

export default pythonApi;
