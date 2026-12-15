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

export type JsonValue =
  | null
  | string
  | number
  | boolean
  | JsonValue[]
  | { [key: string]: JsonValue }
export type SettingType = 'String' | 'Number' | 'Boolean' | 'JSON'
export interface TypedSettingInput {
  key: string
  type: SettingType
  value: JsonValue
}
export interface TypedSetting extends TypedSettingInput {
  version: number
}
export interface SettingPage {
  rows: TypedSetting[]
  total: number
  page: number
  size: number
}
export interface ProjectSummary {
  id: string
  name: string
  role: ProjectRole
}
export interface EnvironmentSummary {
  id: string
  name: string
}

export type SettingAction =
  | 'Initial'
  | 'Create'
  | 'Update'
  | 'Delete'
  | 'Import'
  | 'Restore'
export interface SettingRevision extends TypedSetting {
  deleted: boolean
  action: SettingAction
  actor: string | null
  createdAt: string
}
export interface AuditEvent {
  id: string
  key: string
  version: number
  action: SettingAction
  actor: string | null
  createdAt: string
}
export interface AuditPage {
  rows: AuditEvent[]
  total: number
  page: number
  size: number
}
