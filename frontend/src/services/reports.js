import { apiRequest, endpoint } from './api.js'

export function getRevenueReport(filters = {}) {
  return apiRequest(endpoint('/reports/revenue', filters))
}

export function getOccupancyReport(filters = {}) {
  return apiRequest(endpoint('/reports/occupancy', filters))
}
