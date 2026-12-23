export interface InventoryFields {
  name: string;
  quantity: number;
  storageLocation: string;
  purchaseDate: string | null;
  purchaseLocation: string | null;
  purchasePrice: number | null;
  category: string | null;
  unitPrice: number | null;
}

export interface InventoryItem extends InventoryFields {
  id: number;
  totalPrice: number | null;
}

export interface MaterialSetGroup {
  id: number;
  name: string;
}

export interface PackingTemplateItem {
  /** Existing entry kept so its pledges and ticks survive an edit. */
  id?: number | null;
  name: string;
  quantity: number;
  shared: boolean;
  inventoryId: number | null;
  category: string | null;
  materialSet?: MaterialSetGroup | null;
}

export interface PackingTemplate {
  id: number;
  name: string;
  category: string | null;
  items: PackingTemplateItem[];
  /** State of the list; sent back when saving, so that a stale form cannot undo others' changes. */
  revision?: string;
}

export type PackingListFields = Omit<PackingTemplate, 'id'> & {
  /** Confirms that removed items lose the pledges and ticks they have. */
  discardPledges?: boolean;
};

export interface PackingCheck {
  quantity: number;
  packedQuantity: number;
  fromInventory: boolean;
}

export interface PackingContribution extends PackingCheck {
  member: string;
  mine: boolean;
}

export interface EventPackingItem {
  id: number;
  name: string;
  quantity: number;
  shared: boolean;
  inventoryId: number | null;
  storageLocation: string | null;
  inventoryQuantity: number | null;
  category: string | null;
  inventoryCategory: string | null;
  materialSet?: MaterialSetGroup | null;
  checked: boolean;
  contributions: PackingContribution[];
}

/** A template or material set copied to one event; editable for that event only. */
export interface AttachedPackingList {
  id: number;
  name: string;
  category: string | null;
  /** Copied from a material set rather than a template. */
  assembly: boolean;
  items: EventPackingItem[];
  revision?: string;
}

export interface EventPackingList {
  eventTitle: string;
  /** The viewer may attach another template or set. */
  canAttach: boolean;
  /** The viewer may edit or remove the attached lists (event creator or moderator). */
  canManage: boolean;
  /** Lists attached to this event, oldest first. */
  lists: AttachedPackingList[];
  standardName: string | null;
  standardItems: EventPackingItem[];
  offers: PackingOffer[];
}

export interface PackingOfferInput {
  name: string;
  details: string;
  category: string;
}

export interface PackingOffer {
  id: number;
  name: string;
  details: string | null;
  category: string | null;
  member: string;
  mine: boolean;
}

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const euroUnit = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 6 });

export function packingPrice(value: number | null, perUnit = false): string {
  return value == null ? '—' : (perUnit ? euroUnit : euro).format(value);
}

export function packingTotal(quantity: number, price: number | null): number | null {
  if (price == null || !Number.isInteger(quantity) || quantity < 0 || !Number.isFinite(price)
    || price < 0 || price >= 10_000_000_000) return null;
  // Prices have up to six decimal places. Round the extended price once to cents.
  const [whole, fraction = ''] = price.toFixed(6).split('.');
  const millionths = BigInt(whole + fraction) * BigInt(quantity);
  return Number((millionths + 5000n) / 10000n) / 100;
}

export function packingMatches(search: string, ...fields: (string | null | undefined)[]): boolean {
  const normalize = (value: string) => value.toLocaleLowerCase('de-DE').normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const terms = normalize(search.trim()).split(/\s+/);
  const text = normalize(fields.filter(Boolean).join(' '));
  return terms.every(term => text.includes(term));
}
