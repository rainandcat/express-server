export type ResourceValue = string | number
export interface Resource {
  key: string
  value: ResourceValue
}
export interface ApiError {
  error: string
}

export type ProjectRole = 'Viewer' | 'Editor' | 'Admin'
export interface SessionUser {
  id: string
  email: string
  role: ProjectRole | null
}
