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
  country: { id: string; name: string; token: string }
  mode: 'preview'
  fees: { symbol: string; privateCell: number; publicCell: number }
  origin: Cell
  explored: Cell[]
  frontier: Cell[]
}
export type Presence = { type: 'presence'; sessions: number }
export const key = ({ x, z }: Cell) => x + ',' + z

/** One shared, immutable exploration snapshot per round. Never send hidden terrain. */
export function frontierOf(explored: readonly Cell[]): Cell[] {
  const known = new Set(explored.map(key))
  const border = new Map<string, Cell>()
  for (const { x, z } of explored) {
    for (const next of [
      { x: x + 1, z },
      { x: x - 1, z },
      { x, z: z + 1 },
      { x, z: z - 1 },
    ]) {
      if (!known.has(key(next))) border.set(key(next), next)
    }
  }
  return [...border.values()]
}

// Integer demo prices only. Real chain values must use token base units.
export function previewFees(fees: World['fees'], selection: readonly string[]) {
  const count = new Set(selection).size
  return { maximum: count * fees.privateCell, publicRefund: fees.privateCell - fees.publicCell }
}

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
export interface WalletAdapter {
  names(): string[]
  connect(name: string, genesis: string): Promise<WalletConnection>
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
  worldId: string
  address: string
  network: Network
  genesis: string
  expiresAt: number
}
