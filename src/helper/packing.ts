export interface InventoryFields {
  name: string;
  quantity: number;
  storageLocation: string;
  purchaseDate: string | null;
  purchaseLocation: string | null;
  purchasePrice: number | null;
}

export interface InventoryItem extends InventoryFields {
  id: number;
}

export interface PackingTemplateItem {
  /** Existing entry kept so its pledges and ticks survive an edit. */
  id?: number | null;
  name: string;
  quantity: number;
  shared: boolean;
  inventoryId: number | null;
}

export interface PackingTemplate {
  id: number;
  name: string;
  items: PackingTemplateItem[];
}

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
  checked: boolean;
  contributions: PackingContribution[];
}

export interface EventPackingList {
  eventTitle: string;
  canAttach: boolean;
  canManage: boolean;
  name: string | null;
  items: EventPackingItem[];
  standardName: string | null;
  standardItems: EventPackingItem[];
  offers: PackingOffer[];
}

export interface PackingOfferInput {
  name: string;
  details: string;
}

export interface PackingOffer {
  id: number;
  name: string;
  details: string | null;
  member: string;
  mine: boolean;
}
