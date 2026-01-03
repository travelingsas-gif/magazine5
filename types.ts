export type UserRole = 'ADMIN' | 'OPERATOR' | 'RECEPTION' | 'SUPPLIER';

export interface User {
  id: string; // UUID
  email: string;
  password?: string; // In a real app, never store plain text. For this demo, we follow the prompt's logic.
  name: string;
  role: UserRole;
}

export type ItemType = 'PRODUCT' | 'LINEN';

export interface Product {
  id: string;
  name: string;
  type: ItemType;
  unit: string;
}

export interface Structure {
  id: string;
  name: string;
  address: string;
  image_url?: string;
  access_codes?: string;
}

export interface InventoryItem {
  productId: string;
  quantity: number;
}

export interface Inventory {
  id: number;
  structure_id: string;
  operator_id: string;
  date: string;
  type: ItemType;
  items: InventoryItem[]; // JSONB in Supabase
  signature_url?: string;
  notes?: string;
}

export type OrderStatus = 'PENDING' | 'SENT' | 'DELIVERED';

export interface Order {
  id: number;
  structure_id: string;
  requester_id: string;
  date_created: string;
  status: OrderStatus;
  items: InventoryItem[];
  type: ItemType;
}

export interface DamageReport {
  id: number;
  structure_id: string;
  reporter_id: string;
  date: string;
  notes: string;
  status: string;
}

export type ViewState = 
  | 'login' 
  | 'dashboard' 
  | 'structure' 
  | 'inventory-new' 
  | 'order-new' 
  | 'damage-new' 
  | 'orders-list' 
  | 'admin' 
  | 'supplier';
