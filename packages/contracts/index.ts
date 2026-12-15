export type ResourceValue = string | number
export interface Resource {
  key: string
  value: ResourceValue
}
export interface ApiError {
  error: string
}
