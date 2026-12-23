export * from './admin'
export * from './online'
export * from './online-game'
export * from './autoSteps'
export * from './cardEntries'
export type {
  AccountUser,
  AuthStatus,
  DocumentKind,
  CloudMetadata,
  CloudDocument,
  DocumentWrite,
} from './accounts'

export type Locale = 'en' | 'es'

export const LOCALES: readonly Locale[] = ['en', 'es']

export interface HealthResponse {
  status: 'ok'
  version: string
}
