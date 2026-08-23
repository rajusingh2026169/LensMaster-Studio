import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  Search, 
  Trash2, 
  Package, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  Layers, 
  TrendingDown, 
  TrendingUp, 
  ArrowLeft, 
  Edit3, 
  X, 
  RefreshCw, 
  Box, 
  MapPin, 
  Truck, 
  DollarSign, 
  ArrowDownRight, 
  ArrowUpRight, 
  History,
  FileSpreadsheet,
  AlertCircle
} from 'lucide-react';
import { InventoryItem, InventoryCategory } from '../types';
import { dbInventory } from '../services/dbService';
import { useToast } from './Toast';

// Category Groups & Categories as requested
const MATERIAL_CATEGORIES: { group: string; items: string[] }[] = [
  {
    group: 'Photography Materials',
    items: [
      'Album Sheet',
      'Photo Paper',
      'Frame',
      'Camera Battery',
      'Memory Card',
      'Pen Drive'
    ]
  },
  {
    group: 'Printing Press Materials',
    items: [
      'Flex Roll',
      'Vinyl Roll',
      'Ink',
      'Sticker Paper',
      'Mug Blank',
      'T-Shirt Blank',
      'Wedding Card Paper',
      'Xerox Paper',
      'Spiral Binding Material'
    ]
  },
  {
    group: 'Other Supplies',
    items: [
      'Packaging Box',
      'Lamination Film',
      'Mounting Board',
      'Chemicals',
      'General Consumable'
    ]
  }
];

const UNIT_OPTIONS = [
  'Pcs',
  'Box',
  'Roll',
  'Packet',
  'Liter',
  'Sheet',
  'Meter',
  'Rim',
  'Set',
  'Kg',
  'Unit'
];

interface InventoryProps {
  inventory: InventoryItem[];
  expenses?: any[];
  studioProfile?: any;
}

export default function Inventory({ inventory = [], studioProfile }: InventoryProps) {
  const { showSuccess, showError } = useToast();

  // View state: 'list' | 'add' | 'edit'
  const [viewMode, setViewMode] = useState<'list' | 'add' | 'edit'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterGroup, setFilterGroup] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock'>('all');

  // Editing & Movement Modal State
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [stockMovementItem, setStockMovementItem] = useState<{ item: InventoryItem; mode: 'in' | 'out' } | null>(null);
  const [movementQty, setMovementQty] = useState<string>('');
  const [movementReason, setMovementReason] = useState<string>('');
  const [viewHistoryItem, setViewHistoryItem] = useState<InventoryItem | null>(null);

  // Form Fields
  const [itemId, setItemId] = useState<string>('');
  const [categoryGroup, setCategoryGroup] = useState<string>('Photography Materials');
  const [category, setCategory] = useState<string>('Photo Paper');
  const [materialName, setMaterialName] = useState<string>('');
  const [unit, setUnit] = useState<string>('Pcs');
  const [currentStock, setCurrentStock] = useState<string>('0');
  const [minStockAlert, setMinStockAlert] = useState<string>('5');
  const [purchasePrice, setPurchasePrice] = useState<string>('');
  const [sellingPrice, setSellingPrice] = useState<string>('');
  const [supplierName, setSupplierName] = useState<string>('');
  const [storageLocation, setStorageLocation] = useState<string>('');
  const [description, setDescription] = useState<string>('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);

  // Status helper function
  const getItemStatus = (item: InventoryItem): 'in_stock' | 'low_stock' | 'out_of_stock' => {
    const stock = typeof item.currentStock === 'number' ? item.currentStock : (item.quantity || 0);
    const minAlert = typeof item.minStockAlert === 'number' ? item.minStockAlert : (item.minThreshold ?? 5);

    if (stock <= 0) return 'out_of_stock';
    if (stock <= minAlert) return 'low_stock';
    return 'in_stock';
  };

  // Metrics
  const totalItemsCount = inventory.length;
  const inStockCount = useMemo(() => {
    return inventory.filter(i => getItemStatus(i) === 'in_stock').length;
  }, [inventory]);

  const lowStockCount = useMemo(() => {
    return inventory.filter(i => getItemStatus(i) === 'low_stock').length;
  }, [inventory]);

  const outOfStockCount = useMemo(() => {
    return inventory.filter(i => getItemStatus(i) === 'out_of_stock').length;
  }, [inventory]);

  const totalStockValuation = useMemo(() => {
    return inventory.reduce((sum, i) => {
      const stock = typeof i.currentStock === 'number' ? i.currentStock : (i.quantity || 0);
      const price = typeof i.purchasePrice === 'number' ? i.purchasePrice : (i.rate || 0);
      return sum + (stock * price);
    }, 0);
  }, [inventory]);

  // Open Add Item Form
  const handleOpenAddForm = async () => {
    setEditingItemId(null);
    setCategoryGroup('Photography Materials');
    setCategory('Photo Paper');
    setMaterialName('');
    setUnit('Pcs');
    setCurrentStock('0');
    setMinStockAlert('5');
    setPurchasePrice('');
    setSellingPrice('');
    setSupplierName('');
    setStorageLocation('');
    setDescription('');

    try {
      const nextId = await dbInventory.getNextItemId();
      setItemId(nextId);
    } catch (e) {
      setItemId(`INV-${String(inventory.length + 1).padStart(6, '0')}`);
    }
    setViewMode('add');
  };

  // Open Edit Item Form
  const handleOpenEditForm = (item: InventoryItem) => {
    setEditingItemId(item.id);
    setItemId(item.itemId || `INV-${item.id.slice(-6)}`);
    setCategoryGroup(item.categoryGroup || 'Photography Materials');
    setCategory(item.category || 'Photo Paper');
    setMaterialName(item.materialName || item.itemName || '');
    setUnit(item.unit || 'Pcs');
    setCurrentStock(String(item.currentStock ?? item.quantity ?? 0));
    setMinStockAlert(String(item.minStockAlert ?? item.minThreshold ?? 5));
    setPurchasePrice(item.purchasePrice !== undefined ? String(item.purchasePrice) : (item.rate !== undefined ? String(item.rate) : ''));
    setSellingPrice(item.sellingPrice !== undefined ? String(item.sellingPrice) : '');
    setSupplierName(item.supplierName || '');
    setStorageLocation(item.storageLocation || '');
    setDescription(item.description || '');
    setViewMode('edit');
  };

  // Reset Form
  const handleResetForm = () => {
    if (viewMode === 'edit' && editingItemId) {
      const existing = inventory.find(i => i.id === editingItemId);
      if (existing) {
        handleOpenEditForm(existing);
        return;
      }
    }
    setCategoryGroup('Photography Materials');
    setCategory('Photo Paper');
    setMaterialName('');
    setUnit('Pcs');
    setCurrentStock('0');
    setMinStockAlert('5');
    setPurchasePrice('');
    setSellingPrice('');
    setSupplierName('');
    setStorageLocation('');
    setDescription('');
  };

  // Save Item
  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!materialName.trim()) {
      showError('Please enter a Material / Item Name.');
      return;
    }

    const parsedStock = parseFloat(currentStock);
    const parsedMinAlert = parseFloat(minStockAlert);
    const parsedPurchasePrice = purchasePrice ? parseFloat(purchasePrice) : 0;
    const parsedSellingPrice = sellingPrice ? parseFloat(sellingPrice) : undefined;

    if (isNaN(parsedStock) || parsedStock < 0) {
      showError('Please enter a valid stock quantity.');
      return;
    }

    setIsSubmitting(true);
    try {
      const itemData = {
        itemId: itemId.trim() || `INV-${String(inventory.length + 1).padStart(6, '0')}`,
        categoryGroup,
        category,
        itemName: materialName.trim(),
        materialName: materialName.trim(),
        quantity: parsedStock,
        currentStock: parsedStock,
        minThreshold: isNaN(parsedMinAlert) ? 5 : parsedMinAlert,
        minStockAlert: isNaN(parsedMinAlert) ? 5 : parsedMinAlert,
        unit,
        purchasePrice: isNaN(parsedPurchasePrice) ? 0 : parsedPurchasePrice,
        rate: isNaN(parsedPurchasePrice) ? 0 : parsedPurchasePrice,
        sellingPrice: parsedSellingPrice && !isNaN(parsedSellingPrice) ? parsedSellingPrice : undefined,
        supplierName: supplierName.trim() || undefined,
        storageLocation: storageLocation.trim() || undefined,
        description: description.trim() || undefined,
      };

      if (viewMode === 'edit' && editingItemId) {
        await dbInventory.update(editingItemId, itemData);
        showSuccess(`Inventory item ${itemData.itemId} updated.`);
      } else {
        await dbInventory.add(itemData);
        showSuccess(`Inventory item ${itemData.itemId} added successfully.`);
      }

      setViewMode('list');
      setEditingItemId(null);
    } catch (err: any) {
      console.error('Error saving inventory item:', err);
      showError(err?.message || 'Failed to save inventory item.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Item
  const handleDeleteItem = async (id: string, name: string) => {
    if (confirm(`Are you sure you want to delete "${name}" from inventory?`)) {
      setIsDeletingId(id);
      try {
        await dbInventory.delete(id);
        showSuccess(`Item "${name}" deleted.`);
      } catch (err: any) {
        console.error('Error deleting inventory item:', err);
        showError(err?.message || 'Failed to delete item.');
      } finally {
        setIsDeletingId(null);
      }
    }
  };

  // Quick Stock In / Stock Out Execution
  const handleExecuteStockMovement = async () => {
    if (!stockMovementItem) return;
    const qty = parseFloat(movementQty);
    if (isNaN(qty) || qty <= 0) {
      showError('Please enter a valid positive quantity.');
      return;
    }

    try {
      if (stockMovementItem.mode === 'in') {
        await dbInventory.stockIn(stockMovementItem.item.id, qty, movementReason || 'Restock / Purchase');
        showSuccess(`Added +${qty} ${stockMovementItem.item.unit} to ${stockMovementItem.item.itemName}.`);
      } else {
        await dbInventory.stockOut(stockMovementItem.item.id, qty, movementReason || 'Production / Consumption');
        showSuccess(`Deducted -${qty} ${stockMovementItem.item.unit} from ${stockMovementItem.item.itemName}.`);
      }
      setStockMovementItem(null);
      setMovementQty('');
      setMovementReason('');
    } catch (err: any) {
      console.error('Error recording stock movement:', err);
      showError(err?.message || 'Failed to update stock.');
    }
  };

  // Filtered Inventory List
  const filteredInventory = useMemo(() => {
    return inventory.filter(item => {
      const q = searchQuery.toLowerCase();
      const nameMatch = (item.materialName || item.itemName || '').toLowerCase().includes(q);
      const idMatch = (item.itemId || '').toLowerCase().includes(q);
      const catMatch = (item.category || '').toLowerCase().includes(q);
      const supplierMatch = (item.supplierName || '').toLowerCase().includes(q);
      const locationMatch = (item.storageLocation || '').toLowerCase().includes(q);

      const matchesSearch = !q || nameMatch || idMatch || catMatch || supplierMatch || locationMatch;
      const matchesGroup = filterGroup === 'all' || item.categoryGroup === filterGroup || item.category === filterGroup;

      const status = getItemStatus(item);
      const matchesStatus = filterStatus === 'all' || status === filterStatus;

      return matchesSearch && matchesGroup && matchesStatus;
    });
  }, [inventory, searchQuery, filterGroup, filterStatus]);

  return (
    <div className="space-y-6 font-sans" id="inventory-module-root">
      {/* 1. HEADER & BREADCRUMB */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-gray-200">
        <div>
          <div className="text-xs text-slate-500 font-medium mb-1">
            Home &gt; <span className="text-slate-800 font-semibold">Inventory Management</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-amber-50 text-amber-600 border border-amber-100 shadow-xs">
              <Package className="h-6 w-6" />
            </span>
            Inventory Management
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Track stock levels of photography materials, printing press supplies, alerts, and valuation
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {viewMode === 'list' ? (
            <button
              onClick={handleOpenAddForm}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 active:scale-[0.98] text-white font-bold text-sm shadow-md hover:shadow-lg transition-all duration-150"
              id="add-item-btn"
            >
              <Plus className="h-4 w-4" />
              + Add Item
            </button>
          ) : (
            <button
              onClick={() => {
                setViewMode('list');
                setEditingItemId(null);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-xs transition"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Inventory List
            </button>
          )}
        </div>
      </div>

      {/* 2. STATS SUMMARY CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Inventory Items */}
        <div className="bg-white rounded-2xl border border-gray-200/90 p-4 sm:p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Inventory Items</p>
            <h3 className="text-2xl font-black text-slate-900 mt-1 tracking-tight">
              {totalItemsCount}
            </h3>
            <p className="text-[11px] text-emerald-600 mt-1 font-semibold flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {inStockCount} In Stock
            </p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
            <Package className="h-6 w-6" />
          </div>
        </div>

        {/* Low Stock Alert */}
        <div className="bg-white rounded-2xl border border-gray-200/90 p-4 sm:p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Low Stock Alert</p>
            <h3 className="text-2xl font-black text-amber-600 mt-1 tracking-tight">
              {lowStockCount}
            </h3>
            <p className="text-[11px] text-amber-700 mt-1 font-medium">Needs reordering soon</p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
            <AlertTriangle className="h-6 w-6" />
          </div>
        </div>

        {/* Out of Stock */}
        <div className="bg-white rounded-2xl border border-gray-200/90 p-4 sm:p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Out of Stock</p>
            <h3 className="text-2xl font-black text-rose-600 mt-1 tracking-tight">
              {outOfStockCount}
            </h3>
            <p className="text-[11px] text-rose-700 mt-1 font-medium">Critical replenishment needed</p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 shrink-0">
            <XCircle className="h-6 w-6" />
          </div>
        </div>

        {/* Stock Valuation */}
        <div className="bg-white rounded-2xl border border-gray-200/90 p-4 sm:p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Stock Valuation</p>
            <h3 className="text-2xl font-black text-slate-900 mt-1 tracking-tight">
              ₹{totalStockValuation.toLocaleString('en-IN')}
            </h3>
            <p className="text-[11px] text-slate-500 mt-1 font-medium">Based on purchase prices</p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
            <DollarSign className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* 3. FULL PAGE FORM: ADD / EDIT ITEM */}
      {(viewMode === 'add' || viewMode === 'edit') && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden"
          id="inventory-form-container"
        >
          <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950 p-5 text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-300">
                <Package className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold">
                  {viewMode === 'edit' ? `Edit Item: ${itemId}` : 'Add New Inventory Item'}
                </h2>
                <p className="text-xs text-slate-300">
                  Register raw materials, paper rolls, frames, blanks, or camera peripherals
                </p>
              </div>
            </div>
            <button
              onClick={() => setViewMode('list')}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
              title="Close Form"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSaveItem} className="p-6 sm:p-8 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Item ID (Auto Generate) */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Item ID <span className="text-slate-400 font-normal">(Auto Generated)</span>
                </label>
                <input
                  type="text"
                  value={itemId}
                  onChange={(e) => setItemId(e.target.value)}
                  placeholder="INV-000001"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:bg-white focus:border-amber-500 focus:outline-none transition"
                  required
                />
              </div>

              {/* Material Category Group */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Category Group *
                </label>
                <select
                  value={categoryGroup}
                  onChange={(e) => {
                    setCategoryGroup(e.target.value);
                    const foundGroup = MATERIAL_CATEGORIES.find(g => g.group === e.target.value);
                    if (foundGroup && foundGroup.items.length > 0) {
                      setCategory(foundGroup.items[0]);
                    }
                  }}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:border-amber-500 focus:outline-none transition"
                  required
                >
                  {MATERIAL_CATEGORIES.map(catGroup => (
                    <option key={catGroup.group} value={catGroup.group}>{catGroup.group}</option>
                  ))}
                </select>
              </div>

              {/* Specific Material Category */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Material Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:border-amber-500 focus:outline-none transition"
                  required
                >
                  {MATERIAL_CATEGORIES.find(g => g.group === categoryGroup)?.items.map(itemCat => (
                    <option key={itemCat} value={itemCat}>{itemCat}</option>
                  )) || (
                    <option value={category}>{category}</option>
                  )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Material Name */}
              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Material / Item Name *
                </label>
                <input
                  type="text"
                  value={materialName}
                  onChange={(e) => setMaterialName(e.target.value)}
                  placeholder="e.g. 12x36 Lustre Photo Paper / Flex Frontlit 240 GSM / Sublimation Mug Blank"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-amber-500 focus:outline-none transition"
                  required
                />
              </div>

              {/* Unit */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Measurement Unit *
                </label>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:border-amber-500 focus:outline-none transition"
                  required
                >
                  {UNIT_OPTIONS.map(u => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
              {/* Current Stock */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Current Stock *
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={currentStock}
                  onChange={(e) => setCurrentStock(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:border-amber-500 focus:outline-none transition"
                  required
                />
              </div>

              {/* Minimum Stock Alert */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Minimum Stock Alert *
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={minStockAlert}
                  onChange={(e) => setMinStockAlert(e.target.value)}
                  placeholder="5"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 focus:border-amber-500 focus:outline-none transition"
                  required
                />
              </div>

              {/* Purchase Price */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Purchase Price (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-slate-400 font-bold text-xs">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={purchasePrice}
                    onChange={(e) => setPurchasePrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-white border border-slate-200 rounded-xl pl-8 pr-3.5 py-2.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-amber-500 focus:outline-none transition"
                  />
                </div>
              </div>

              {/* Selling Price */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Selling Price (₹) <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-slate-400 font-bold text-xs">₹</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-white border border-slate-200 rounded-xl pl-8 pr-3.5 py-2.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-amber-500 focus:outline-none transition"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Supplier Name */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Supplier / Vendor Name
                </label>
                <input
                  type="text"
                  value={supplierName}
                  onChange={(e) => setSupplierName(e.target.value)}
                  placeholder="e.g. Kodak India / Star Flex Distributors"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-amber-500 focus:outline-none transition"
                />
              </div>

              {/* Storage Location */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Storage Location / Shelf / Bin
                </label>
                <input
                  type="text"
                  value={storageLocation}
                  onChange={(e) => setStorageLocation(e.target.value)}
                  placeholder="e.g. Rack A-3 / Dark Room Shelf 2 / Flex Stand"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 placeholder-slate-400 focus:border-amber-500 focus:outline-none transition"
                />
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Description / Technical Specifications
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Enter roll size, micron thickness, brand, warranty or compatibility notes..."
                className="w-full bg-white border border-slate-200 rounded-xl p-3 text-xs font-medium text-slate-800 placeholder-slate-400 focus:border-amber-500 focus:outline-none transition"
              />
            </div>

            {/* Buttons: Save Item, Reset, Cancel */}
            <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setViewMode('list');
                  setEditingItemId(null);
                }}
                className="px-5 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetForm}
                className="px-5 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs transition"
              >
                Reset
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-7 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white font-bold text-xs shadow-md hover:shadow-lg active:scale-95 transition flex items-center gap-2"
                id="save-item-btn"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Saving Item...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Save Item
                  </>
                )}
              </button>
            </div>
          </form>
        </motion.div>
      )}

      {/* 4. INVENTORY TABLE & FILTERS */}
      {viewMode === 'list' && (
        <div className="bg-white rounded-2xl border border-gray-200/90 shadow-xs overflow-hidden">
          {/* Table Header Controls */}
          <div className="p-4 sm:p-5 border-b border-gray-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <span>Inventory Items & Stock Levels</span>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
                  {filteredInventory.length} of {inventory.length}
                </span>
              </h2>

              {/* Search Bar */}
              <div className="relative w-full sm:w-72">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search item, category, supplier, location..."
                  className="w-full bg-slate-50 border border-slate-200 text-xs rounded-xl pl-9 pr-4 py-2 focus:bg-white focus:border-amber-500 focus:outline-none transition"
                />
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400 pointer-events-none" />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                {/* Category Group Filter */}
                <select
                  value={filterGroup}
                  onChange={(e) => setFilterGroup(e.target.value)}
                  className="bg-slate-50 border border-slate-200 text-xs rounded-lg px-2.5 py-1.5 font-medium text-slate-700 focus:outline-none"
                >
                  <option value="all">All Category Groups</option>
                  <option value="Photography Materials">Photography Materials</option>
                  <option value="Printing Press Materials">Printing Press Materials</option>
                  <option value="Other Supplies">Other Supplies</option>
                </select>

                {/* Status Filter Tabs */}
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-bold text-slate-600">
                  <button
                    onClick={() => setFilterStatus('all')}
                    className={`px-3 py-1 rounded-md transition ${filterStatus === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'hover:text-slate-900'}`}
                  >
                    All Status
                  </button>
                  <button
                    onClick={() => setFilterStatus('in_stock')}
                    className={`px-3 py-1 rounded-md transition flex items-center gap-1 ${filterStatus === 'in_stock' ? 'bg-white text-emerald-700 shadow-xs' : 'hover:text-slate-900'}`}
                  >
                    <span className="h-2 w-2 rounded-full bg-emerald-500"></span> In Stock
                  </button>
                  <button
                    onClick={() => setFilterStatus('low_stock')}
                    className={`px-3 py-1 rounded-md transition flex items-center gap-1 ${filterStatus === 'low_stock' ? 'bg-white text-amber-700 shadow-xs' : 'hover:text-slate-900'}`}
                  >
                    <span className="h-2 w-2 rounded-full bg-amber-500"></span> Low Stock
                  </button>
                  <button
                    onClick={() => setFilterStatus('out_of_stock')}
                    className={`px-3 py-1 rounded-md transition flex items-center gap-1 ${filterStatus === 'out_of_stock' ? 'bg-white text-rose-700 shadow-xs' : 'hover:text-slate-900'}`}
                  >
                    <span className="h-2 w-2 rounded-full bg-rose-500"></span> Out of Stock
                  </button>
                </div>
              </div>

              {(filterGroup !== 'all' || filterStatus !== 'all' || searchQuery) && (
                <button
                  onClick={() => {
                    setFilterGroup('all');
                    setFilterStatus('all');
                    setSearchQuery('');
                  }}
                  className="p-1.5 text-xs text-amber-700 hover:bg-amber-50 rounded-lg font-bold transition"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3.5">Item Name</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Stock</th>
                  <th className="px-4 py-3.5">Unit</th>
                  <th className="px-4 py-3.5">Purchase Price</th>
                  <th className="px-4 py-3.5">Supplier</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                {filteredInventory.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                      <Package className="h-10 w-10 mx-auto mb-2 text-slate-300" />
                      <p className="font-semibold text-slate-600 text-sm">No inventory items found</p>
                      <p className="text-xs text-slate-400 mt-0.5">Click "+ Add Item" above to add your materials and stock</p>
                    </td>
                  </tr>
                ) : (
                  filteredInventory.map((item) => {
                    const status = getItemStatus(item);
                    const stock = typeof item.currentStock === 'number' ? item.currentStock : (item.quantity || 0);
                    const minAlert = typeof item.minStockAlert === 'number' ? item.minStockAlert : (item.minThreshold ?? 5);
                    const price = typeof item.purchasePrice === 'number' ? item.purchasePrice : (item.rate || 0);

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                        {/* Item Name */}
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2">
                            <div className="font-bold text-slate-900">
                              {item.materialName || item.itemName || 'Material'}
                            </div>
                            {item.itemId && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-100 text-slate-600 border border-slate-200">
                                {item.itemId}
                              </span>
                            )}
                          </div>
                          {item.storageLocation && (
                            <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                              <MapPin className="h-3 w-3 text-slate-400" />
                              <span>{item.storageLocation}</span>
                            </div>
                          )}
                        </td>

                        {/* Category */}
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-bold text-[11px] border border-slate-200">
                            {item.category || item.categoryGroup || 'General'}
                          </span>
                        </td>

                        {/* Stock */}
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="font-black text-slate-900 text-sm">
                            {stock}
                          </div>
                          <div className="text-[10px] text-slate-400">Min: {minAlert}</div>
                        </td>

                        {/* Unit */}
                        <td className="px-4 py-3.5 whitespace-nowrap font-semibold text-slate-600">
                          {item.unit || 'Pcs'}
                        </td>

                        {/* Purchase Price */}
                        <td className="px-4 py-3.5 whitespace-nowrap font-bold text-slate-900">
                          ₹{price.toLocaleString('en-IN')}
                          {item.sellingPrice ? (
                            <span className="block text-[10px] text-emerald-600 font-normal">
                              Sell: ₹{item.sellingPrice}
                            </span>
                          ) : null}
                        </td>

                        {/* Supplier */}
                        <td className="px-4 py-3.5 whitespace-nowrap text-slate-600">
                          {item.supplierName || '—'}
                        </td>

                        {/* Status (🟢 In Stock, 🟡 Low Stock, 🔴 Out of Stock) */}
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {status === 'in_stock' && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[11px] border border-emerald-200">
                              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                              🟢 In Stock
                            </span>
                          )}
                          {status === 'low_stock' && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 font-bold text-[11px] border border-amber-200">
                              <span className="h-2 w-2 rounded-full bg-amber-500"></span>
                              🟡 Low Stock
                            </span>
                          )}
                          {status === 'out_of_stock' && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 font-bold text-[11px] border border-rose-200">
                              <span className="h-2 w-2 rounded-full bg-rose-500"></span>
                              🔴 Out of Stock
                            </span>
                          )}
                        </td>

                        {/* Actions (Stock In / Stock Out / Edit / Delete) */}
                        <td className="px-4 py-3.5 whitespace-nowrap text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            {/* Stock In Button */}
                            <button
                              onClick={() => {
                                setStockMovementItem({ item, mode: 'in' });
                                setMovementQty('10');
                                setMovementReason('Restock / Purchase');
                              }}
                              className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white border border-emerald-200 transition font-bold text-[11px] flex items-center gap-0.5 active:scale-95"
                              title="Stock In (+)"
                            >
                              <ArrowUpRight className="h-3 w-3" /> In
                            </button>

                            {/* Stock Out Button */}
                            <button
                              onClick={() => {
                                setStockMovementItem({ item, mode: 'out' });
                                setMovementQty('1');
                                setMovementReason('Order Production');
                              }}
                              className="px-2 py-1 rounded-lg bg-orange-50 text-orange-700 hover:bg-orange-600 hover:text-white border border-orange-200 transition font-bold text-[11px] flex items-center gap-0.5 active:scale-95"
                              title="Stock Out (-)"
                            >
                              <ArrowDownRight className="h-3 w-3" /> Out
                            </button>

                            {/* Edit */}
                            <button
                              onClick={() => handleOpenEditForm(item)}
                              className="p-1.5 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-600 hover:text-white border border-amber-200 transition active:scale-95"
                              title="Edit Item"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>

                            {/* Delete */}
                            <button
                              onClick={() => handleDeleteItem(item.id, item.materialName || item.itemName || 'this item')}
                              disabled={isDeletingId === item.id}
                              className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white border border-rose-200 transition active:scale-95 disabled:opacity-50"
                              title="Delete Item"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. STOCK IN / STOCK OUT ADJUSTMENT MODAL */}
      {stockMovementItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className={`p-2 rounded-xl ${stockMovementItem.mode === 'in' ? 'bg-emerald-50 text-emerald-600' : 'bg-orange-50 text-orange-600'}`}>
                  {stockMovementItem.mode === 'in' ? <ArrowUpRight className="h-5 w-5" /> : <ArrowDownRight className="h-5 w-5" />}
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {stockMovementItem.mode === 'in' ? 'Stock In (Add Supply)' : 'Stock Out (Deduct Usage)'}
                  </h3>
                  <p className="text-xs text-slate-500">{stockMovementItem.item.itemName}</p>
                </div>
              </div>
              <button
                onClick={() => setStockMovementItem(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex justify-between text-xs">
                <span className="text-slate-500 font-medium">Current Stock Level:</span>
                <span className="font-bold text-slate-900">
                  {stockMovementItem.item.currentStock ?? stockMovementItem.item.quantity ?? 0} {stockMovementItem.item.unit}
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Quantity to {stockMovementItem.mode === 'in' ? 'Add' : 'Deduct'} ({stockMovementItem.item.unit}) *
                </label>
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  value={movementQty}
                  onChange={(e) => setMovementQty(e.target.value)}
                  placeholder="Enter quantity"
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm font-bold text-slate-800 focus:border-amber-500 focus:outline-none"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Reason / Order Ref / Invoice #
                </label>
                <input
                  type="text"
                  value={movementReason}
                  onChange={(e) => setMovementReason(e.target.value)}
                  placeholder={stockMovementItem.mode === 'in' ? 'e.g. New Shipment received from vendor' : 'e.g. Used for Wedding Album Order #ORD-1002'}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-800 focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStockMovementItem(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteStockMovement}
                className={`px-5 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 shadow ${
                  stockMovementItem.mode === 'in'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-orange-600 hover:bg-orange-700'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
                Confirm {stockMovementItem.mode === 'in' ? 'Stock In' : 'Stock Out'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
