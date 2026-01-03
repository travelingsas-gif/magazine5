import { User } from './types';

export const SUPABASE_URL = 'https://vkcqbcglkvvmkkugtvtd.supabase.co';
export const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZrY3FiY2dsa3Z2bWtrdWd0dnRkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjczNTQyNTEsImV4cCI6MjA4MjkzMDI1MX0.hIx76CetZiLgOJvmj1E8HXI7YR-arVJCoM52Al4UQN4';

// Mock Initial Data for fallback if DB is empty or connection fails
export const MOCK_USERS: User[] = [
    { id: '1', email: 'admin@hotel.com', password: '123', name: 'Mario Rossi', role: 'ADMIN' },
    { id: '2', email: 'op@hotel.com', password: '123', name: 'Luigi Verdi', role: 'OPERATOR' },
    { id: '3', email: 'supplier@laundry.com', password: '123', name: 'Lavanderia Express', role: 'SUPPLIER' }
];