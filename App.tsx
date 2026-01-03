import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  Building2, LayoutDashboard, ShoppingCart, Shirt, Truck, 
  LogOut, Menu, X, MapPin, Box, AlertTriangle, ArrowLeft, Camera,
  Plus, Trash2, Edit2, Users
} from 'lucide-react';
import { supabase } from './services/supabase';
import { analyzeInventoryImage } from './services/geminiService';
import { Button } from './components/Button';
import { User, Product, Structure, Inventory, Order, DamageReport, ViewState, ItemType } from './types';
import { MOCK_USERS } from './constants';

const App: React.FC = () => {
  // State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [view, setView] = useState<ViewState>('login');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  
  // Data State
  const [users, setUsers] = useState<User[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [structures, setStructures] = useState<Structure[]>([]);
  const [inventories, setInventories] = useState<Inventory[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [damageReports, setDamageReports] = useState<DamageReport[]>([]);

  // Selection State
  const [selectedStructureId, setSelectedStructureId] = useState<string | null>(null);
  const [activeType, setActiveType] = useState<ItemType>('PRODUCT');
  
  // Form State
  const [loginEmail, setLoginEmail] = useState('admin@hotel.com');
  const [loginPass, setLoginPass] = useState('password');
  const [inventoryQuantities, setInventoryQuantities] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState('');
  const [signature, setSignature] = useState('');
  
  // Admin Form State
  const [editingUser, setEditingUser] = useState<Partial<User> | null>(null);
  const [editingStructure, setEditingStructure] = useState<Partial<Structure> | null>(null);

  // --- Initialization ---

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const results = await Promise.all([
        supabase.from('users').select('*'),
        supabase.from('products').select('*'),
        supabase.from('structures').select('*'),
        supabase.from('inventories').select('*'),
        supabase.from('orders').select('*'),
        supabase.from('damage_reports').select('*')
      ]);

      // Fallback to mock/empty if Supabase is empty or fails silently
      setUsers((results[0].data as User[]) || MOCK_USERS);
      setProducts((results[1].data as Product[]) || []);
      setStructures((results[2].data as Structure[]) || []);
      setInventories((results[3].data as Inventory[]) || []);
      setOrders((results[4].data as Order[]) || []);
      setDamageReports((results[5].data as DamageReport[]) || []);

    } catch (error) {
      console.error("Error fetching data", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Only fetch if authenticated or on load if using implicit auth
    if (currentUser) {
      fetchData();
    }
  }, [currentUser, fetchData]);

  // --- Auth Logic ---

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    // Simulate Login (In real app, use supabase.auth.signInWithPassword)
    // Here we use the fetched/mock users array
    const foundUser = users.find(u => u.email === loginEmail && u.password === loginPass) || 
                      MOCK_USERS.find(u => u.email === loginEmail && u.password === loginPass);

    if (foundUser) {
      // Cast is safe here for demo purposes
      const user = foundUser as unknown as User; 
      setCurrentUser(user);
      if (user.role === 'SUPPLIER') {
        setView('supplier');
      } else {
        setView('dashboard');
      }
    } else {
      alert('Invalid credentials');
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setView('login');
    setSelectedStructureId(null);
  };

  // --- Action Handlers ---

  const handleAIAnalysis = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      if (event.target?.result) {
        setLoading(true);
        const relevantProducts = products.filter(p => p.type === activeType);
        const estimatedItems = await analyzeInventoryImage(event.target.result as string, relevantProducts);
        
        const newQuantities = { ...inventoryQuantities };
        estimatedItems.forEach(item => {
            const product = relevantProducts.find(p => p.name.toLowerCase().includes(item.productName.toLowerCase()));
            if (product) {
                newQuantities[product.id] = item.estimatedQuantity;
            }
        });
        setInventoryQuantities(newQuantities);
        setLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const saveInventory = async () => {
    if (!selectedStructureId || !currentUser) return;
    
    const items = Object.entries(inventoryQuantities)
      .filter(([_, qty]) => qty > 0)
      .map(([pid, qty]) => ({ productId: pid, quantity: qty }));

    if (items.length === 0) return alert("No items counted");
    if (!signature) return alert("Signature required");

    const payload = {
        structure_id: selectedStructureId,
        operator_id: currentUser.id,
        date: new Date().toISOString(),
        items,
        signature_url: signature,
        type: activeType,
        notes
    };

    const { data, error } = await supabase.from('inventories').insert(payload).select();
    if (!error && data) {
        setInventories([...inventories, data[0] as Inventory]);
        setView('structure');
        // Reset form
        setInventoryQuantities({});
        setNotes('');
        setSignature('');
    } else {
        alert("Failed to save inventory");
    }
  };

  const saveOrder = async () => {
    if (!selectedStructureId || !currentUser) return;

    const items = Object.entries(inventoryQuantities)
      .filter(([_, qty]) => qty > 0)
      .map(([pid, qty]) => ({ productId: pid, quantity: qty }));

    if (items.length === 0) return alert("Select at least one product");

    const payload = {
        structure_id: selectedStructureId,
        requester_id: currentUser.id,
        date_created: new Date().toISOString(),
        status: 'PENDING',
        items,
        type: activeType
    };

    const { data, error } = await supabase.from('orders').insert(payload).select();
    if (!error && data) {
        setOrders([...orders, data[0] as Order]);
        setView('structure');
        setInventoryQuantities({});
    }
  };

  const saveDamage = async () => {
    if (!selectedStructureId || !currentUser || !notes) return alert("Description required");

    const payload = {
        structure_id: selectedStructureId,
        reporter_id: currentUser.id,
        date: new Date().toISOString(),
        notes,
        status: 'OPEN',
        items: []
    };

    const { data, error } = await supabase.from('damage_reports').insert(payload).select();
    if (!error && data) {
        setDamageReports([...damageReports, data[0] as DamageReport]);
        setView('structure');
        setNotes('');
    }
  };

  const updateOrderStatus = async (orderId: number, status: string) => {
    const { error } = await supabase.from('orders').update({ status }).eq('id', orderId);
    if (!error) {
        setOrders(orders.map(o => o.id === orderId ? { ...o, status: status as any } : o));
    }
  };

  // --- Admin Handlers ---
  const saveUser = async () => {
      if (!editingUser?.email || !editingUser.role) return alert("Email and Role required");
      
      const payload = { ...editingUser, id: editingUser.id || crypto.randomUUID() };
      
      let error;
      if (editingUser.id) {
         const res = await supabase.from('users').update(payload).eq('id', editingUser.id);
         error = res.error;
      } else {
         const res = await supabase.from('users').insert(payload);
         error = res.error;
      }

      if (!error) {
          await fetchData();
          setEditingUser(null);
      } else {
          alert("Error saving user");
      }
  };

  const deleteUser = async (id: string) => {
      if(!confirm("Are you sure?")) return;
      const { error } = await supabase.from('users').delete().eq('id', id);
      if(!error) fetchData();
  };

  const saveStructure = async () => {
      if (!editingStructure?.name) return alert("Name required");
      
      const payload = { ...editingStructure, id: editingStructure.id || crypto.randomUUID() };
      
      let error;
      if (editingStructure.id) {
         const res = await supabase.from('structures').update(payload).eq('id', editingStructure.id);
         error = res.error;
      } else {
         const res = await supabase.from('structures').insert(payload);
         error = res.error;
      }

      if (!error) {
          await fetchData();
          setEditingStructure(null);
      } else {
          alert("Error saving structure");
      }
  };

  const deleteStructure = async (id: string) => {
      if(!confirm("Are you sure?")) return;
      const { error } = await supabase.from('structures').delete().eq('id', id);
      if(!error) fetchData();
  };


  // --- Helper Components ---

  const formatDate = (d: string) => new Date(d).toLocaleDateString() + ' ' + new Date(d).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});

  const renderSidebar = () => (
    <>
      <div className="md:hidden bg-white shadow-sm p-4 flex justify-between items-center sticky top-0 z-20 w-full fixed">
        <h1 className="text-xl font-bold text-emerald-700">CleanManage</h1>
        <button onClick={() => setIsMenuOpen(!isMenuOpen)}><Menu /></button>
      </div>

      <aside className={`fixed inset-y-0 left-0 transform ${isMenuOpen ? 'translate-x-0' : '-translate-x-full'} md:relative md:translate-x-0 transition duration-200 ease-in-out w-64 bg-slate-900 text-white p-6 flex flex-col z-30 h-screen overflow-y-auto`}>
        <div className="hidden md:flex items-center gap-2 mb-10">
            <Building2 className="text-emerald-400" />
            <span className="text-xl font-bold">CleanManage</span>
        </div>
        
        <div className="mb-6 pb-6 border-b border-slate-700">
            <p className="text-sm font-medium">{currentUser?.name}</p>
            <p className="text-xs text-slate-400 capitalize">{currentUser?.role}</p>
        </div>

        <nav className="space-y-2 flex-1">
            {currentUser?.role !== 'SUPPLIER' ? (
            <>
                <Button variant={view === 'dashboard' ? 'primary' : 'ghost'} className="w-full justify-start" onClick={() => { setView('dashboard'); setIsMenuOpen(false); }}>
                    <LayoutDashboard size={20} /> Zone / Structures
                </Button>
                
                {currentUser?.role === 'ADMIN' && (
                    <Button variant={view === 'admin' ? 'primary' : 'ghost'} className="w-full justify-start mt-4" onClick={() => { setView('admin'); setIsMenuOpen(false); }}>
                        <Users size={20} /> Admin Panel
                    </Button>
                )}

                <div className="pt-4 text-xs text-slate-500 font-bold uppercase">Operations</div>
                <Button variant={view === 'orders-list' && activeType === 'PRODUCT' ? 'primary' : 'ghost'} className="w-full justify-start" onClick={() => { setView('orders-list'); setActiveType('PRODUCT'); setIsMenuOpen(false); }}>
                    <ShoppingCart size={20} /> Product Orders
                </Button>
                <Button variant={view === 'orders-list' && activeType === 'LINEN' ? 'primary' : 'ghost'} className="w-full justify-start" onClick={() => { setView('orders-list'); setActiveType('LINEN'); setIsMenuOpen(false); }}>
                    <Shirt size={20} /> Linen Orders
                </Button>
            </>
            ) : (
                <Button variant="primary" className="w-full justify-start" onClick={() => setView('supplier')}>
                    <Truck size={20} /> Supplier Portal
                </Button>
            )}
        </nav>

        <Button variant="ghost" className="justify-start mt-4 text-slate-400 hover:text-white" onClick={handleLogout}>
            <LogOut size={20} /> Logout
        </Button>
      </aside>
    </>
  );

  // --- Views ---

  if (!currentUser || view === 'login') {
    return (
      <div className="w-full min-h-screen flex items-center justify-center bg-gray-100 p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-md">
            <div className="text-center mb-8">
                <div className="bg-emerald-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Building2 className="text-emerald-600 w-8 h-8" />
                </div>
                <h2 className="text-2xl font-bold text-gray-800">CleanManage</h2>
                <p className="text-gray-500">Portal Access</p>
            </div>
            <form onSubmit={handleLogin} className="space-y-4">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                    <input type="email" value={loginEmail} onChange={e => setLoginEmail(e.target.value)} className="w-full border border-gray-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                    <input type="password" value={loginPass} onChange={e => setLoginPass(e.target.value)} className="w-full border border-gray-300 rounded-lg p-3 outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
                <Button type="submit" className="w-full py-3" isLoading={loading}>Login</Button>
            </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-gray-50">
        {renderSidebar()}
        
        <main className="flex-1 overflow-y-auto h-screen p-4 md:p-8">
            {/* Dashboard View */}
            {view === 'dashboard' && (
                <div>
                    <h1 className="text-3xl font-bold text-gray-800 mb-6">Zones & Structures</h1>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {structures.map(s => (
                            <div key={s.id} onClick={() => { setSelectedStructureId(s.id); setView('structure'); }} className="group bg-white rounded-2xl shadow-sm hover:shadow-xl transition cursor-pointer border border-gray-100 overflow-hidden">
                                <div className="h-48 bg-gray-200 relative">
                                    <img src={s.image_url || 'https://picsum.photos/800/400'} alt={s.name} className="w-full h-full object-cover" />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent flex items-end p-6">
                                        <h3 className="text-white font-bold text-xl">{s.name}</h3>
                                    </div>
                                </div>
                                <div className="p-6">
                                    <p className="text-gray-500 flex items-center gap-2"><MapPin size={16} className="text-emerald-500" /> {s.address}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Structure Detail View */}
            {view === 'structure' && selectedStructureId && (() => {
                const s = structures.find(x => x.id === selectedStructureId);
                if(!s) return <div>Not Found</div>;
                const structOrders = orders.filter(o => o.structure_id === s.id);
                const structDamages = damageReports.filter(d => d.structure_id === s.id);

                return (
                    <div>
                        <Button variant="ghost" onClick={() => setView('dashboard')} className="mb-4 pl-0">
                            <ArrowLeft size={16} /> Back
                        </Button>
                        <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
                            <h1 className="text-3xl font-bold text-gray-800">{s.name}</h1>
                            <p className="text-gray-500">{s.address}</p>
                            <div className="mt-2 inline-block bg-gray-100 px-3 py-1 rounded text-sm font-mono text-gray-600 border">Code: {s.access_codes}</div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
                            <div onClick={() => { setActiveType('PRODUCT'); setView('inventory-new'); }} className="cursor-pointer bg-emerald-50 border border-emerald-100 p-6 rounded-xl hover:shadow-md transition">
                                <Box className="text-emerald-600 w-8 h-8 mb-2" />
                                <h3 className="font-bold text-emerald-900">Product Inventory</h3>
                            </div>
                            <div onClick={() => { setActiveType('LINEN'); setView('inventory-new'); }} className="cursor-pointer bg-indigo-50 border border-indigo-100 p-6 rounded-xl hover:shadow-md transition">
                                <Shirt className="text-indigo-600 w-8 h-8 mb-2" />
                                <h3 className="font-bold text-indigo-900">Linen Count</h3>
                            </div>
                            <div onClick={() => { setActiveType('PRODUCT'); setView('order-new'); }} className="cursor-pointer bg-orange-50 border border-orange-100 p-6 rounded-xl hover:shadow-md transition">
                                <ShoppingCart className="text-orange-600 w-8 h-8 mb-2" />
                                <h3 className="font-bold text-orange-900">Order Supplies</h3>
                            </div>
                            <div onClick={() => { setActiveType('LINEN'); setView('order-new'); }} className="cursor-pointer bg-sky-50 border border-sky-100 p-6 rounded-xl hover:shadow-md transition">
                                <Shirt className="text-sky-600 w-8 h-8 mb-2" />
                                <h3 className="font-bold text-sky-900">Order Linen</h3>
                            </div>
                            <div onClick={() => setView('damage-new')} className="cursor-pointer bg-red-50 border border-red-100 p-6 rounded-xl hover:shadow-md transition">
                                <AlertTriangle className="text-red-600 w-8 h-8 mb-2" />
                                <h3 className="font-bold text-red-900">Report Damage</h3>
                            </div>
                        </div>

                        <h3 className="font-bold text-lg mb-4">Recent Activity</h3>
                        <div className="space-y-4">
                            {structOrders.slice(0, 3).map(o => (
                                <div key={o.id} className={`bg-white p-4 rounded shadow-sm border flex justify-between border-l-4 ${o.status === 'PENDING' ? 'border-l-yellow-400' : 'border-l-green-500'}`}>
                                    <div><span className="font-bold">Order {o.type}</span> <span className="text-sm text-gray-500">{formatDate(o.date_created)}</span></div>
                                    <span className="text-xs px-2 py-1 bg-gray-100 rounded">{o.status}</span>
                                </div>
                            ))}
                            {structDamages.slice(0, 3).map(d => (
                                <div key={d.id} className="bg-white p-4 rounded shadow-sm border border-l-4 border-l-red-500">
                                    <div><span className="font-bold">Damage</span> <span className="text-sm text-gray-500">{formatDate(d.date)}</span></div>
                                    <p className="text-sm text-gray-600">{d.notes}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                );
            })()}

            {/* Inventory / Order Forms */}
            {(view === 'inventory-new' || view === 'order-new') && (() => {
                const isInv = view === 'inventory-new';
                const currentProds = products.filter(p => p.type === activeType);
                return (
                    <div className="max-w-2xl mx-auto">
                        <Button variant="ghost" onClick={() => setView('structure')} className="mb-4 pl-0">Cancel</Button>
                        <h2 className="text-2xl font-bold mb-6">{isInv ? 'New Inventory' : 'New Order'} - {activeType}</h2>

                        {isInv && (
                            <div className="bg-blue-50 p-4 rounded-lg mb-6 border border-blue-100">
                                <label className="flex items-center gap-3 cursor-pointer">
                                    <div className="bg-blue-600 text-white p-2 rounded-full"><Camera /></div>
                                    <div>
                                        <span className="font-bold text-blue-900 block">{loading ? 'Analyzing...' : 'AI Auto-Fill'}</span>
                                        <span className="text-xs text-blue-700">Upload shelf photo</span>
                                    </div>
                                    <input type="file" accept="image/*" className="hidden" onChange={handleAIAnalysis} />
                                </label>
                            </div>
                        )}

                        <div className="bg-white rounded-lg shadow-sm border p-4 mb-6 space-y-3">
                            {currentProds.map(p => (
                                <div key={p.id} className="flex justify-between items-center py-2 border-b last:border-0">
                                    <span>{p.name} <span className="text-xs text-gray-400">({p.unit})</span></span>
                                    <input 
                                        type="number" 
                                        value={inventoryQuantities[p.id] || ''} 
                                        onChange={(e) => setInventoryQuantities({...inventoryQuantities, [p.id]: parseInt(e.target.value) || 0})}
                                        className="w-24 border rounded p-2 text-center" 
                                        placeholder="0"
                                    />
                                </div>
                            ))}
                        </div>

                        {isInv && (
                            <>
                                <input type="text" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional notes..." className="w-full border p-3 rounded mb-4" />
                                <input type="text" value={signature} onChange={e => setSignature(e.target.value)} placeholder="Your Signature (Name Surname)" className="w-full border p-3 rounded mb-6 font-bold bg-gray-50" />
                            </>
                        )}

                        <Button onClick={isInv ? saveInventory : saveOrder} className="w-full py-3 text-lg" isLoading={loading}>
                            {isInv ? 'Save Inventory' : 'Submit Order'}
                        </Button>
                    </div>
                );
            })()}

            {/* Damage Report Form */}
            {view === 'damage-new' && (
                <div className="max-w-xl mx-auto">
                    <Button variant="ghost" onClick={() => setView('structure')} className="mb-4 pl-0">Cancel</Button>
                    <h2 className="text-2xl font-bold mb-6 text-red-600">Report Damage</h2>
                    <textarea value={notes} onChange={e => setNotes(e.target.value)} className="w-full h-40 border p-4 rounded-lg mb-4" placeholder="Describe what is broken..."></textarea>
                    <Button variant="danger" onClick={saveDamage} className="w-full py-3">Submit Report</Button>
                </div>
            )}

            {/* Orders List View (Admin/Reception/Operator) */}
            {view === 'orders-list' && (
                <div>
                    <h2 className="text-2xl font-bold mb-6">{activeType} Orders</h2>
                    <div className="space-y-4">
                        {orders.filter(o => o.type === activeType).sort((a,b) => new Date(b.date_created).getTime() - new Date(a.date_created).getTime()).map(o => {
                            const s = structures.find(x => x.id === o.structure_id);
                            const isAdmin = currentUser.role === 'ADMIN' || currentUser.role === 'RECEPTION';
                            return (
                                <div key={o.id} className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                                    <div className="flex justify-between mb-2">
                                        <h3 className="font-bold text-lg">{s?.name || 'Unknown Structure'}</h3>
                                        <span className={`px-2 py-1 rounded text-xs font-bold ${o.status === 'PENDING' ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700'}`}>{o.status}</span>
                                    </div>
                                    <div className="text-sm text-gray-500 mb-4">Date: {formatDate(o.date_created)}</div>
                                    <ul className="mb-4 text-sm bg-gray-50 p-3 rounded">
                                        {o.items.map((item, idx) => {
                                            const p = products.find(x => x.id === item.productId);
                                            return <li key={idx}>{p?.name || 'Item'} x {item.quantity}</li>
                                        })}
                                    </ul>
                                    {isAdmin && o.status === 'PENDING' && (
                                        <Button onClick={() => updateOrderStatus(o.id, 'SENT')} variant="primary" className="text-sm">Mark as SENT</Button>
                                    )}
                                    {isAdmin && o.status === 'SENT' && (
                                        <Button onClick={() => updateOrderStatus(o.id, 'DELIVERED')} className="bg-blue-600 hover:bg-blue-700 text-white text-sm">Mark as DELIVERED</Button>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Admin Panel */}
            {view === 'admin' && currentUser.role === 'ADMIN' && (
                <div className="space-y-8">
                    <h1 className="text-3xl font-bold">Admin Panel</h1>
                    
                    {/* Users Section */}
                    <div className="bg-white rounded-xl shadow p-6">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-xl font-bold">Users Management</h2>
                            <Button onClick={() => setEditingUser({ role: 'OPERATOR' })}><Plus size={16} /> Add User</Button>
                        </div>
                        {editingUser && (
                            <div className="bg-gray-50 p-4 rounded mb-4 border space-y-3">
                                <h3 className="font-bold">Edit User</h3>
                                <input placeholder="Name" className="border p-2 rounded w-full" value={editingUser.name || ''} onChange={e => setEditingUser({...editingUser, name: e.target.value})} />
                                <input placeholder="Email" className="border p-2 rounded w-full" value={editingUser.email || ''} onChange={e => setEditingUser({...editingUser, email: e.target.value})} />
                                <input placeholder="Password" type="password" className="border p-2 rounded w-full" value={editingUser.password || ''} onChange={e => setEditingUser({...editingUser, password: e.target.value})} />
                                <select className="border p-2 rounded w-full" value={editingUser.role || 'OPERATOR'} onChange={e => setEditingUser({...editingUser, role: e.target.value as any})}>
                                    <option value="ADMIN">Admin</option>
                                    <option value="OPERATOR">Operator</option>
                                    <option value="RECEPTION">Reception</option>
                                    <option value="SUPPLIER">Supplier</option>
                                </select>
                                <div className="flex gap-2">
                                    <Button onClick={saveUser}>Save</Button>
                                    <Button variant="secondary" onClick={() => setEditingUser(null)}>Cancel</Button>
                                </div>
                            </div>
                        )}
                        <table className="w-full text-left text-sm">
                            <thead><tr className="border-b"><th className="p-2">Name</th><th className="p-2">Role</th><th className="p-2">Actions</th></tr></thead>
                            <tbody>
                                {users.map(u => (
                                    <tr key={u.id} className="border-b last:border-0">
                                        <td className="p-2">{u.name}</td>
                                        <td className="p-2"><span className="text-xs bg-gray-100 px-2 py-1 rounded">{u.role}</span></td>
                                        <td className="p-2 flex gap-2">
                                            <button onClick={() => setEditingUser(u)} className="text-blue-600"><Edit2 size={16} /></button>
                                            <button onClick={() => deleteUser(u.id)} className="text-red-600"><Trash2 size={16} /></button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Structures Section */}
                    <div className="bg-white rounded-xl shadow p-6">
                         <div className="flex justify-between items-center mb-4">
                            <h2 className="text-xl font-bold">Structures Management</h2>
                            <Button onClick={() => setEditingStructure({})}><Plus size={16} /> Add Structure</Button>
                        </div>
                        {editingStructure && (
                            <div className="bg-gray-50 p-4 rounded mb-4 border space-y-3">
                                <h3 className="font-bold">Edit Structure</h3>
                                <input placeholder="Name" className="border p-2 rounded w-full" value={editingStructure.name || ''} onChange={e => setEditingStructure({...editingStructure, name: e.target.value})} />
                                <input placeholder="Address" className="border p-2 rounded w-full" value={editingStructure.address || ''} onChange={e => setEditingStructure({...editingStructure, address: e.target.value})} />
                                <input placeholder="Image URL" className="border p-2 rounded w-full" value={editingStructure.image_url || ''} onChange={e => setEditingStructure({...editingStructure, image_url: e.target.value})} />
                                <input placeholder="Access Codes" className="border p-2 rounded w-full" value={editingStructure.access_codes || ''} onChange={e => setEditingStructure({...editingStructure, access_codes: e.target.value})} />
                                <div className="flex gap-2">
                                    <Button onClick={saveStructure}>Save</Button>
                                    <Button variant="secondary" onClick={() => setEditingStructure(null)}>Cancel</Button>
                                </div>
                            </div>
                        )}
                         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {structures.map(s => (
                                <div key={s.id} className="border p-4 rounded flex justify-between items-center">
                                    <div>
                                        <div className="font-bold">{s.name}</div>
                                        <div className="text-xs text-gray-500">{s.address}</div>
                                    </div>
                                    <div className="flex gap-2">
                                        <button onClick={() => setEditingStructure(s)} className="text-blue-600"><Edit2 size={16} /></button>
                                        <button onClick={() => deleteStructure(s.id)} className="text-red-600"><Trash2 size={16} /></button>
                                    </div>
                                </div>
                            ))}
                         </div>
                    </div>
                </div>
            )}

            {/* Supplier Portal */}
            {view === 'supplier' && (
                <div>
                     <h2 className="text-2xl font-bold mb-6">Supplier Portal</h2>
                     <div className="bg-white rounded-xl shadow overflow-hidden mb-8">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-gray-50">
                                <tr><th className="p-4">Date</th><th className="p-4">Structure</th><th className="p-4">Status</th></tr>
                            </thead>
                            <tbody>
                                {orders.filter(o => o.type === 'PRODUCT' && o.status !== 'PENDING').map(o => {
                                    const s = structures.find(x => x.id === o.structure_id);
                                    return (
                                        <tr key={o.id} className="border-b">
                                            <td className="p-4">{formatDate(o.date_created)}</td>
                                            <td className="p-4">{s?.name || '-'}</td>
                                            <td className="p-4 font-bold">{o.status}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                     </div>

                     <h3 className="font-bold text-lg mb-4">Structure Access Codes</h3>
                     <div className="grid gap-4">
                        {structures.map(s => (
                            <div key={s.id} className="bg-white p-4 rounded border flex justify-between items-center">
                                <span>{s.name}</span>
                                <code className="bg-gray-100 p-2 rounded font-mono font-bold">{s.access_codes || 'N/A'}</code>
                            </div>
                        ))}
                     </div>
                </div>
            )}

        </main>
    </div>
  );
};

export default App;
