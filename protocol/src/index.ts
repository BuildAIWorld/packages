export type Network = 'vara' | 'ethereum' | 'bsc'
export interface NetworkStatus {
  network: Network
  name: string
  genesisHash: string
  finalizedHeight: number
  finalizedHash: string
  symbol: string
  decimals: number
  checkedAt: string
}
export interface Cell {
  x: number
  z: number
}
export interface World {
  environment: 'dev' | 'test' | 'main'
  continent: Network
  fees: { symbol: string; privateCell: number; publicCell: number }
  explored: Cell[]
  frontier: Cell[]
}
export type Presence = { type: 'presence'; sessions: number }

// Shared ports. Network implementations and the game depend on this package independently.
export interface ChainReader {
  readonly network: Network
  status(): Promise<NetworkStatus>
}
export interface IdentityProvider {
  readonly network: Network
  readonly genesis: string
  normalize(address: string): string
  verify(address: string, message: string, signature: string): Promise<boolean>
}
export interface WalletAccount {
  address: string
  name?: string
  genesisHash?: string | null
}
export interface WalletConnection {
  accounts: WalletAccount[]
  sign(address: string, message: string): Promise<string>
  subscribe?(onChange: (accounts: WalletAccount[]) => void): () => void
}
export interface WorldConfig {
  environment: World['environment']
  continent: Network
  symbol: string
}

export interface CountrySummary extends Country {
  explored?: number
  total?: number
  owned?: number
}

export interface AtlasReader {
  // Exact decimal native units. No float rounding or locally estimated balances.
  availableBalance(): Promise<string>
  countries(): Promise<CountrySummary[]>
  snapshot(country: string): Promise<LandSnapshot>
  close(): void
}

export interface WalletAdapter {
  atlas?(genesis: string, address?: string): Promise<AtlasReader>
  land?(player: PlayerSession, country: string): Promise<LandClient>
  passports?(player: PlayerSession): Promise<PassportClient>
  names(): string[]
  connect(name: string, genesis: string, expectedAddress?: string): Promise<WalletConnection>
}
export interface LoginChallenge {
  nonce: string
  expiresAt: number
}

// Both sides derive exactly the same text. The browser never signs arbitrary server-provided bytes.
export function loginMessage(
  challenge: LoginChallenge,
  origin: string,
  network: Network,
  genesis: string,
  address: string,
) {
  if (!/^[a-f0-9]{64}$/.test(challenge.nonce) || !Number.isSafeInteger(challenge.expiresAt))
    throw Error('Invalid challenge')
  return [
    'MyAIWorld | Sign in only. No payment or transaction.',
    'Origin: ' + origin,
    'Network: ' + network,
    'Genesis: ' + genesis,
    'Address: ' + address,
    'Nonce: ' + challenge.nonce,
    'Expires: ' + new Date(challenge.expiresAt).toISOString(),
  ].join('\n')
}
export interface PlayerSession {
  address: string
  network: Network
  genesis: string
  expiresAt: number
}

export interface PublicProfile {
  name: string
  bio: string
  avatar: number
}

// A fingerprint of the finalized identity, independent of the rendering assets.
export interface Passport extends PublicProfile {
  hash: string
  serial: number
  issuedAt: number
  owner: string
}
export interface PassportReceipt {
  height: number
  blockHash: string
  transaction?: string
}
export interface Country {
  /** Issuer's permanent country code, scoped to network and passport program. */
  issuerCode: number
  messageLimit: number
  treasury?: string
  passportContract?: string
  nativeSymbol: string
  id: string
  name: string
  token: string
  price: string
  treasuryShare: string
  operatorShare: string
  passport?: Passport
}
export interface PassportQuote {
  estimatedFee: string
  canPay: boolean
  pay(wallet: WalletConnection, submitted: () => void): Promise<Passport>
}
export interface PassportClient {
  receipt(country: string, book: Passport): Promise<PassportReceipt>
  list(): Promise<Country[]>
  quote(country: string, profile: PublicProfile): Promise<PassportQuote>
  close(): void
}

// Finalized land state only. Coordinates are local to a country.
export interface Plot extends Cell {
  elevation: number
  wood: number
  ore: number
  private: boolean
  discoverer: string
  round: number
}
export interface ResourceSite extends Cell {
  version: number
  wood: number
  ore: number
  owner?: string
  share: number | null
  carry: { wood: number; ore: number }
}
export interface ResourceStock {
  inventory: { wood: number; ore: number }
  sites: ResourceSite[]
}
export type GatherAction = 'wood' | 'ore' | 'open' | 'close'
export interface GatherQuote extends LandQuote {
  collector: number
  proprietor: number
}
export interface LandSnapshot {
  stock?: ResourceStock
  country: string
  owner: string
  genesis: Cell[]
  width: number
  height: number
  plots: Plot[]
  round: number
  deadline: number
  block: number
  window: number
  batch: number
  fees: World['fees']
  unassigned: { wood: number; ore: number }
  pending: Cell[]
  last?: { round: number; cells: Cell[]; charged: number }
}
export interface LandQuote {
  canPay: boolean
  networkReserve: string
  submit(wallet: WalletConnection, submitted: () => void): Promise<void>
}
export interface LandClient {
  snapshot(): Promise<LandSnapshot>
  gather(site: ResourceSite, action: GatherAction, amount: number): Promise<GatherQuote>
  quote(round: number, cells: Cell[]): Promise<LandQuote>
  close(): void
}
export * from './worldGrid.js'
export * from './route.js'
export * from './plotAddress.js'
