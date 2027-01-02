import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  Timestamp,
  writeBatch,
  where,
  runTransaction,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { Customer, Booking, Invoice, Expense, InventoryItem, Employee, Team, TeamAssignment, CalendarItem, Inquiry, Quotation, PaymentRecord, WorkOrder, AttendanceRecord, SalaryRecord, LeaveRequest, EmployeeJobAssignment, ServiceCategory, StudioService, StudioPackage, StatusHistoryItem, BookingStatus, InquiryStatus, QuotationStatus, PaymentStatus, InvoiceStatus, PlatformPaymentSettings, SubscriptionPaymentRecord, SubscriptionBillingDuration, PaymentMethod, FollowUpLog, InquiryInternalNote, InquiryAttachment, PublicStudioCatalog, PublicCatalogCategory, PublicCatalogService, PublicCatalogPackage, SubscriptionPlanConfig } from '../types';
import { derivePaymentStatusAfterCollection, generateReceiptNumber, getBookingOrderNumber, roundCurrency } from '../utils/paymentUtils';
import { generateInquiryNumber, cleanPhoneDigits, validateMobileNumber, normalizeInquirySource } from '../utils/inquiryUtils';
import { DEFAULT_SUBSCRIPTION_PLANS, normalizeSubscriptionPlans } from '../utils/subscriptionPlanUtils';

/**
 * Utility function to recursively strip keys with `undefined` values from an object.
 * Firestore `setDoc`, `updateDoc`, and `addDoc` throw an error if any field is `undefined`.
 */
export function cleanUndefined<T>(obj: T): T {
  if (obj === null || obj === undefined || typeof obj !== 'object') {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(cleanUndefined) as unknown as T;
  }
  const result: any = {};
  for (const key of Object.keys(obj)) {
    const val = (obj as any)[key];
    if (val !== undefined) {
      if (val !== null && typeof val === 'object' && !(val instanceof Date)) {
        result[key] = cleanUndefined(val);
      } else {
        result[key] = val;
      }
    }
  }
  return result;
}

// Global tenant context state to partition all collections dynamically
let currentStudioId: string | null = null;

export const tenantContext = {
  setStudioId: (studioId: string | null) => {
    currentStudioId = studioId;
  },
  getStudioId: () => {
    return currentStudioId;
  }
};

function getStudioIdOrThrow(): string {
  if (!currentStudioId) {
    throw new Error("No active studio ID set in database service. User must be logged in.");
  }
  return currentStudioId;
}

// ==========================================
// 1. CUSTOMERS SERVICE
// ==========================================

export const dbCustomers = {
  subscribe: (callback: (customers: Customer[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'customers');
    const q = query(colRef, orderBy('createdAt', 'desc'));
    
    return onSnapshot(
      q,
      (snapshot) => {
        const customers: Customer[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          customers.push({ id: doc.id, ...doc.data() } as Customer);
        });
        callback(customers);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/customers`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  add: async (customer: Omit<Customer, 'id' | 'createdAt'>): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'customers');
    const newDocRef = doc(colRef); // Generate unique ID client-side

    let generatedCustomId = customer.customerId;
    if (!generatedCustomId) {
      try {
        const snap = await getDocs(colRef);
        let maxNum = 0;
        snap.forEach((d) => {
          if (d.id === '_init') return;
          const data = d.data() as Customer;
          if (data.customerId && typeof data.customerId === 'string' && data.customerId.startsWith('CUS-')) {
            const num = parseInt(data.customerId.replace('CUS-', ''), 10);
            if (!isNaN(num) && num > maxNum) {
              maxNum = num;
            }
          }
        });
        if (maxNum === 0) {
          let count = 0;
          snap.forEach((d) => {
            if (d.id !== '_init') count++;
          });
          maxNum = count;
        }
        generatedCustomId = `CUS-${String(maxNum + 1).padStart(4, '0')}`;
      } catch (err) {
        generatedCustomId = `CUS-${String(Math.floor(1000 + Math.random() * 9000))}`;
      }
    }

    const fullCustomer: Customer = {
      ...customer,
      customerId: generatedCustomId,
      id: newDocRef.id,
      createdAt: new Date().toISOString(),
    };

    try {
      await setDoc(newDocRef, cleanUndefined(fullCustomer));
      return newDocRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studios/${studioId}/customers/${newDocRef.id}`);
      throw error;
    }
  },

  findOrCreateByPhone: async (customerData: {
    name: string;
    phone: string;
    whatsappNumber?: string;
    email?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    notes?: string;
  }): Promise<{ id: string; customerId?: string; isNew: boolean }> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'customers');
    
    // Normalize phone (strip spaces, dashes)
    const cleanPhone = (customerData.phone || '').trim().replace(/[^0-9]/g, '');
    
    if (cleanPhone) {
      try {
        const snap = await getDocs(colRef);
        for (const d of snap.docs) {
          if (d.id === '_init') continue;
          const data = d.data() as Customer;
          const docPhone = (data.phone || '').trim().replace(/[^0-9]/g, '');
          if (docPhone && (docPhone === cleanPhone || docPhone.slice(-10) === cleanPhone.slice(-10))) {
            // Existing customer found - return existing reference
            return { id: d.id, customerId: data.customerId, isNew: false };
          }
        }
      } catch (e) {
        console.warn('Error checking existing customer by phone:', e);
      }
    }

    // Not found, create new customer
    const newId = await dbCustomers.add({
      name: customerData.name || 'Valued Customer',
      phone: customerData.phone || '',
      whatsappNumber: customerData.whatsappNumber || customerData.phone || '',
      email: customerData.email || '',
      address: customerData.address || '',
      city: customerData.city || '',
      state: customerData.state || '',
      pincode: customerData.pincode || '',
      notes: customerData.notes || '',
    });

    return { id: newId, isNew: true };
  },

  update: async (id: string, customer: Partial<Customer>): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'customers', id);
    try {
      await updateDoc(docRef, cleanUndefined({ ...customer }));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/customers/${id}`);
      throw error;
    }
  },

  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'customers', id);
    try {
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studios/${studioId}/customers/${id}`);
      throw error;
    }
  },
};

// ==========================================
// 2. BOOKINGS SERVICE
// ==========================================

export const dbBookings = {
  subscribe: (callback: (bookings: Booking[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'bookings');
    const q = query(colRef, orderBy('createdAt', 'desc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const bookings: Booking[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          bookings.push({ id: doc.id, ...doc.data() } as Booking);
        });
        callback(bookings);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/bookings`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  add: async (booking: Omit<Booking, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'bookings');
    const newDocRef = doc(colRef);
    const nowStr = new Date().toISOString();
    const fullBooking: Booking = {
      ...booking,
      id: newDocRef.id,
      createdAt: nowStr,
      updatedAt: nowStr,
    };

    try {
      await setDoc(newDocRef, cleanUndefined(fullBooking));
      return newDocRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studios/${studioId}/bookings/${newDocRef.id}`);
      throw error;
    }
  },

  update: async (id: string, booking: Partial<Booking>): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'bookings', id);
    const nowStr = new Date().toISOString();
    try {
      await updateDoc(docRef, cleanUndefined({
        ...booking,
        updatedAt: nowStr,
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/bookings/${id}`);
      throw error;
    }
  },

  updateStatus: async (
    id: string,
    newStatus: BookingStatus,
    updatedBy: string = 'Studio Admin',
    notes?: string,
    extraFields?: Partial<Booking>
  ): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'bookings', id);
    const now = new Date().toISOString();
    try {
      const snap = await getDoc(docRef);
      const existingData = snap.exists() ? (snap.data() as Booking) : null;
      const fromStatus = existingData?.status;
      const history = existingData?.history ? [...existingData.history] : [];

      const historyEntry: StatusHistoryItem = {
        id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        fromStatus,
        toStatus: newStatus,
        timestamp: now,
        updatedBy,
        notes,
      };
      history.push(historyEntry);

      const updates: Partial<Booking> = {
        status: newStatus,
        updatedAt: now,
        updatedBy,
        history,
        ...extraFields,
      };

      await updateDoc(docRef, cleanUndefined(updates));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/bookings/${id}`);
      throw error;
    }
  },

  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'bookings', id);
    try {
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studios/${studioId}/bookings/${id}`);
      throw error;
    }
  },
};

// ==========================================
// 3. INVOICES SERVICE
// ==========================================

export const dbInvoices = {
  subscribe: (callback: (invoices: Invoice[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'invoices');
    const q = query(colRef, orderBy('createdAt', 'desc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const invoices: Invoice[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          invoices.push({ id: doc.id, ...doc.data() } as Invoice);
        });
        callback(invoices);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/invoices`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  add: async (invoice: Omit<Invoice, 'id' | 'createdAt'>): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'invoices');
    const newDocRef = doc(colRef);
    const fullInvoice: Invoice = {
      ...invoice,
      id: newDocRef.id,
      createdAt: new Date().toISOString(),
    };

    try {
      await setDoc(newDocRef, cleanUndefined(fullInvoice));
      return newDocRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studios/${studioId}/invoices/${newDocRef.id}`);
      throw error;
    }
  },

  update: async (id: string, invoice: Partial<Invoice>): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'invoices', id);
    try {
      await updateDoc(docRef, cleanUndefined({ ...invoice, updatedAt: new Date().toISOString() }));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/invoices/${id}`);
      throw error;
    }
  },

  updateStatus: async (
    id: string,
    newStatus: string,
    updatedBy: string = 'Studio Admin',
    notes?: string,
    extraFields?: Partial<Invoice>
  ): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'invoices', id);
    const now = new Date().toISOString();
    try {
      const snap = await getDoc(docRef);
      const existingData = snap.exists() ? (snap.data() as Invoice) : null;
      const fromStatus = existingData?.status || existingData?.paymentStatus;
      const history = existingData?.history ? [...existingData.history] : [];

      const historyEntry: StatusHistoryItem = {
        id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        fromStatus,
        toStatus: newStatus,
        timestamp: now,
        updatedBy,
        notes,
      };
      history.push(historyEntry);

      let paymentStatus: PaymentStatus = existingData?.paymentStatus || 'unpaid';
      if (['paid', 'unpaid', 'partially_paid', 'draft', 'overdue', 'cancelled'].includes(newStatus)) {
        paymentStatus = newStatus as PaymentStatus;
      }

      const updates: Partial<Invoice> = {
        status: newStatus as any,
        paymentStatus,
        updatedAt: now,
        updatedBy,
        history,
        ...extraFields,
      };

      await updateDoc(docRef, cleanUndefined(updates));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/invoices/${id}`);
      throw error;
    }
  },
  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'invoices', id);
    try {
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studios/${studioId}/invoices/${id}`);
      throw error;
    }
  },
};

// ==========================================
// 4. EXPENSES SERVICE
// ==========================================

export const dbExpenses = {
  subscribe: (callback: (expenses: Expense[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'expenses');
    const q = query(colRef, orderBy('createdAt', 'desc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const expenses: Expense[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          const data = doc.data() as Expense;
          expenses.push({ 
            id: doc.id, 
            ...data,
            // Fallback backward compatibility for date fields
            date: data.expenseDate || data.date || new Date().toISOString().split('T')[0],
            expenseDate: data.expenseDate || data.date || new Date().toISOString().split('T')[0],
            expenseName: data.expenseName || (data.description ? data.description.split('\n')[0] : 'Expense'),
          } as Expense);
        });
        // Sort by date/createdAt desc
        expenses.sort((a, b) => {
          const dateA = new Date(a.expenseDate || a.date || a.createdAt).getTime();
          const dateB = new Date(b.expenseDate || b.date || b.createdAt).getTime();
          return dateB - dateA;
        });
        callback(expenses);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/expenses`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  getNextExpenseId: async (): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'expenses');
    try {
      const snap = await getDocs(colRef);
      let maxNum = 0;
      snap.forEach((d) => {
        if (d.id === '_init') return;
        const data = d.data();
        const customId = data.expenseId;
        if (customId && typeof customId === 'string' && customId.startsWith('EXP-')) {
          const num = parseInt(customId.replace('EXP-', ''), 10);
          if (!isNaN(num) && num > maxNum) {
            maxNum = num;
          }
        }
      });
      return `EXP-${String(maxNum + 1).padStart(6, '0')}`;
    } catch (e) {
      console.warn('Error calculating next expense ID, using fallback:', e);
      return `EXP-${String(Date.now()).slice(-6)}`;
    }
  },

  add: async (expense: Omit<Expense, 'id' | 'createdAt'> & { expenseId?: string }): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'expenses');
    const newDocRef = doc(colRef);
    const nowStr = new Date().toISOString();

    let finalExpenseId = expense.expenseId;
    if (!finalExpenseId) {
      finalExpenseId = await dbExpenses.getNextExpenseId();
    }

    const fullExpense: Expense = {
      ...expense,
      id: newDocRef.id,
      expenseId: finalExpenseId,
      date: expense.expenseDate || expense.date || nowStr.split('T')[0],
      expenseDate: expense.expenseDate || expense.date || nowStr.split('T')[0],
      createdAt: nowStr,
      updatedAt: nowStr,
    };

    try {
      await setDoc(newDocRef, cleanUndefined(fullExpense));
      return newDocRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studios/${studioId}/expenses/${newDocRef.id}`);
      throw error;
    }
  },

  update: async (id: string, expense: Partial<Expense>): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'expenses', id);
    try {
      await updateDoc(docRef, cleanUndefined({ 
        ...expense,
        updatedAt: new Date().toISOString(),
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/expenses/${id}`);
      throw error;
    }
  },

  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'expenses', id);
    try {
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studios/${studioId}/expenses/${id}`);
      throw error;
    }
  },
};

// ==========================================
// 5. INVENTORY SERVICE
// ==========================================

export const dbInventory = {
  subscribe: (callback: (inventory: InventoryItem[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'inventory');
    const q = query(colRef, orderBy('itemName', 'asc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const inventory: InventoryItem[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          const data = doc.data() as InventoryItem;
          const currentStock = typeof data.currentStock === 'number' ? data.currentStock : (data.quantity || 0);
          const minThreshold = typeof data.minStockAlert === 'number' ? data.minStockAlert : (data.minThreshold ?? 5);
          const purchasePrice = typeof data.purchasePrice === 'number' ? data.purchasePrice : (data.rate || 0);
          
          inventory.push({ 
            id: doc.id, 
            ...data,
            itemName: data.itemName || data.materialName || 'Item',
            materialName: data.materialName || data.itemName || 'Item',
            quantity: currentStock,
            currentStock: currentStock,
            minThreshold: minThreshold,
            minStockAlert: minThreshold,
            purchasePrice: purchasePrice,
            rate: purchasePrice,
          } as InventoryItem);
        });
        callback(inventory);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/inventory`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  getNextItemId: async (): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'inventory');
    try {
      const snap = await getDocs(colRef);
      let maxNum = 0;
      snap.forEach((d) => {
        if (d.id === '_init') return;
        const data = d.data();
        const customId = data.itemId;
        if (customId && typeof customId === 'string' && customId.startsWith('INV-')) {
          const num = parseInt(customId.replace('INV-', ''), 10);
          if (!isNaN(num) && num > maxNum) {
            maxNum = num;
          }
        }
      });
      return `INV-${String(maxNum + 1).padStart(6, '0')}`;
    } catch (e) {
      console.warn('Error calculating next inventory item ID, using fallback:', e);
      return `INV-${String(Date.now()).slice(-6)}`;
    }
  },

  add: async (item: Omit<InventoryItem, 'id' | 'updatedAt'> & { itemId?: string }): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'inventory');
    const newDocRef = doc(colRef);
    const nowStr = new Date().toISOString();

    let finalItemId = item.itemId;
    if (!finalItemId) {
      finalItemId = await dbInventory.getNextItemId();
    }

    const currentQty = typeof item.currentStock === 'number' ? item.currentStock : (item.quantity || 0);
    const minAlert = typeof item.minStockAlert === 'number' ? item.minStockAlert : (item.minThreshold ?? 5);
    const pPrice = typeof item.purchasePrice === 'number' ? item.purchasePrice : (item.rate || 0);

    const fullItem: InventoryItem = {
      ...item,
      id: newDocRef.id,
      itemId: finalItemId,
      itemName: item.itemName || item.materialName || 'Material',
      materialName: item.materialName || item.itemName || 'Material',
      quantity: currentQty,
      currentStock: currentQty,
      minThreshold: minAlert,
      minStockAlert: minAlert,
      purchasePrice: pPrice,
      rate: pPrice,
      createdAt: nowStr,
      updatedAt: nowStr,
    };

    try {
      await setDoc(newDocRef, cleanUndefined(fullItem));
      return newDocRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studios/${studioId}/inventory/${newDocRef.id}`);
      throw error;
    }
  },

  update: async (id: string, item: Partial<InventoryItem>): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'inventory', id);
    
    const updates: Partial<InventoryItem> = {
      ...item,
      updatedAt: new Date().toISOString(),
    };
    if (typeof item.currentStock === 'number') updates.quantity = item.currentStock;
    if (typeof item.quantity === 'number') updates.currentStock = item.quantity;
    if (typeof item.minStockAlert === 'number') updates.minThreshold = item.minStockAlert;
    if (typeof item.minThreshold === 'number') updates.minStockAlert = item.minThreshold;
    if (typeof item.purchasePrice === 'number') updates.rate = item.purchasePrice;
    if (typeof item.rate === 'number') updates.purchasePrice = item.rate;
    if (item.materialName) updates.itemName = item.materialName;
    if (item.itemName) updates.materialName = item.itemName;

    try {
      await updateDoc(docRef, cleanUndefined(updates));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/inventory/${id}`);
      throw error;
    }
  },

  stockIn: async (id: string, addQuantity: number, reason: string = 'Purchase / Restock'): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'inventory', id);
    const snap = await getDoc(docRef);
    if (!snap.exists()) throw new Error('Inventory item not found');
    const existing = snap.data() as InventoryItem;
    const currentQty = existing.quantity || existing.currentStock || 0;
    const newQty = currentQty + addQuantity;
    const history = existing.stockHistory || [];
    history.push({
      id: `sm-${Date.now()}`,
      type: 'stock_in',
      quantity: addQuantity,
      date: new Date().toISOString(),
      reason,
    });

    await updateDoc(docRef, cleanUndefined({
      quantity: newQty,
      currentStock: newQty,
      stockHistory: history,
      updatedAt: new Date().toISOString(),
    }));
  },

  stockOut: async (id: string, removeQuantity: number, reason: string = 'Used for Order / Production'): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'inventory', id);
    const snap = await getDoc(docRef);
    if (!snap.exists()) throw new Error('Inventory item not found');
    const existing = snap.data() as InventoryItem;
    const currentQty = existing.quantity || existing.currentStock || 0;
    const newQty = Math.max(0, currentQty - removeQuantity);
    const history = existing.stockHistory || [];
    history.push({
      id: `sm-${Date.now()}`,
      type: 'stock_out',
      quantity: removeQuantity,
      date: new Date().toISOString(),
      reason,
    });

    await updateDoc(docRef, cleanUndefined({
      quantity: newQty,
      currentStock: newQty,
      stockHistory: history,
      updatedAt: new Date().toISOString(),
    }));
  },

  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'inventory', id);
    try {
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studios/${studioId}/inventory/${id}`);
      throw error;
    }
  },
};

// ==========================================
// 6. EMPLOYEES SERVICE
// ==========================================

export const dbEmployees = {
  subscribe: (callback: (employees: Employee[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'employees');
    const q = query(colRef, orderBy('name', 'asc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const employees: Employee[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          employees.push({ id: doc.id, ...doc.data() } as Employee);
        });
        callback(employees);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/employees`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  add: async (employee: Omit<Employee, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'employees');
    const newDocRef = doc(colRef);
    const nowStr = new Date().toISOString();
    const fullEmp: Employee = {
      ...employee,
      id: newDocRef.id,
      createdAt: nowStr,
      updatedAt: nowStr,
    };

    try {
      await setDoc(newDocRef, cleanUndefined(fullEmp));
      return newDocRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studios/${studioId}/employees/${newDocRef.id}`);
      throw error;
    }
  },

  update: async (id: string, employee: Partial<Employee>): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'employees', id);
    try {
      await updateDoc(docRef, cleanUndefined({
        ...employee,
        updatedAt: new Date().toISOString(),
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/employees/${id}`);
      throw error;
    }
  },

  updateStatus: async (
    id: string,
    newStatus: Employee['status'],
    updatedBy: string = 'Studio Admin',
    notes?: string,
    extraFields?: Partial<Employee>
  ): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'employees', id);
    const now = new Date().toISOString();
    try {
      const snap = await getDoc(docRef);
      const existingData = snap.exists() ? (snap.data() as Employee) : null;
      const fromStatus = existingData?.status;
      const history = existingData?.history ? [...existingData.history] : [];

      const historyEntry: StatusHistoryItem = {
        id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        fromStatus,
        toStatus: newStatus,
        timestamp: now,
        updatedBy,
        notes,
      };
      history.push(historyEntry);

      const updates: Partial<Employee> = {
        status: newStatus,
        updatedAt: now,
        updatedBy,
        history,
        ...extraFields,
      };

      await updateDoc(docRef, cleanUndefined(updates));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/employees/${id}`);
      throw error;
    }
  },

  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'employees', id);
    try {
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studios/${studioId}/employees/${id}`);
      throw error;
    }
  },
};

// ==========================================
// 7. TEAMS SERVICE
// ==========================================

export const dbTeams = {
  subscribe: (callback: (teams: Team[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'teams');
    const q = query(colRef, orderBy('name', 'asc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const teams: Team[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          teams.push({ id: doc.id, ...doc.data() } as Team);
        });
        callback(teams);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/teams`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  add: async (team: Omit<Team, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'teams');
    const newDocRef = doc(colRef);
    const nowStr = new Date().toISOString();
    const fullTeam: Team = {
      ...team,
      id: newDocRef.id,
      createdAt: nowStr,
      updatedAt: nowStr,
    };

    try {
      await setDoc(newDocRef, cleanUndefined(fullTeam));
      return newDocRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studios/${studioId}/teams/${newDocRef.id}`);
      throw error;
    }
  },

  update: async (id: string, team: Partial<Team>): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'teams', id);
    try {
      await updateDoc(docRef, cleanUndefined({
        ...team,
        updatedAt: new Date().toISOString(),
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/teams/${id}`);
      throw error;
    }
  },

  updateAvailability: async (
    id: string,
    newAvailability: Team['availability'],
    updatedBy: string = 'Studio Admin',
    notes?: string,
    extraFields?: Partial<Team>
  ): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'teams', id);
    const now = new Date().toISOString();
    try {
      const snap = await getDoc(docRef);
      const existingData = snap.exists() ? (snap.data() as Team) : null;
      const fromStatus = existingData?.availability;
      const history = existingData?.history ? [...existingData.history] : [];

      const historyEntry: StatusHistoryItem = {
        id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        fromStatus,
        toStatus: newAvailability,
        timestamp: now,
        updatedBy,
        notes,
      };
      history.push(historyEntry);

      const updates: Partial<Team> = {
        availability: newAvailability,
        updatedAt: now,
        updatedBy,
        history,
        ...extraFields,
      };

      await updateDoc(docRef, cleanUndefined(updates));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/teams/${id}`);
      throw error;
    }
  },

  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'teams', id);
    try {
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studios/${studioId}/teams/${id}`);
      throw error;
    }
  },
};

// ==========================================
// 8. ASSIGNMENTS SERVICE
// ==========================================

export const dbAssignments = {
  subscribe: (callback: (assignments: any[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'assignments');

    return onSnapshot(
      colRef,
      (snapshot) => {
        const list: any[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          list.push({ id: doc.id, ...doc.data() });
        });
        callback(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/assignments`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  setAssignment: async (orderId: string, assignment: TeamAssignment & { bookingDate: string }): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'assignments', orderId);
    try {
      await setDoc(docRef, cleanUndefined({
        ...assignment,
        orderId,
        updatedAt: new Date().toISOString()
      }), { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `studios/${studioId}/assignments/${orderId}`);
      throw error;
    }
  },

  deleteAssignment: async (orderId: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'assignments', orderId);
    try {
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studios/${studioId}/assignments/${orderId}`);
      throw error;
    }
  }
};

// ==========================================
// 8B. ATTENDANCE SERVICE
// ==========================================

export const dbAttendance = {
  subscribe: (callback: (records: AttendanceRecord[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'attendance');
    const q = query(colRef, orderBy('date', 'desc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const records: AttendanceRecord[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          records.push({ id: doc.id, ...doc.data() } as AttendanceRecord);
        });
        callback(records);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/attendance`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  addOrUpdate: async (record: Omit<AttendanceRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'attendance');
    const recordId = record.id || `${record.employeeId}_${record.date}`;
    const docRef = doc(colRef, recordId);
    const nowStr = new Date().toISOString();

    const fullRecord: AttendanceRecord = {
      id: recordId,
      ...record,
      createdAt: nowStr,
      updatedAt: nowStr,
    };

    try {
      await setDoc(docRef, cleanUndefined(fullRecord), { merge: true });
      return recordId;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `studios/${studioId}/attendance/${recordId}`);
      throw error;
    }
  },

  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'attendance', id);
    try {
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studios/${studioId}/attendance/${id}`);
      throw error;
    }
  }
};

// ==========================================
// 8C. PAYROLL / SALARY SERVICE
// ==========================================

export const dbPayroll = {
  subscribe: (callback: (records: SalaryRecord[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'payroll');
    const q = query(colRef, orderBy('month', 'desc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const records: SalaryRecord[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          records.push({ id: doc.id, ...doc.data() } as SalaryRecord);
        });
        callback(records);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/payroll`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  add: async (record: Omit<SalaryRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'payroll');
    const newDocRef = doc(colRef);
    const nowStr = new Date().toISOString();
    const fullRecord: SalaryRecord = {
      ...record,
      id: newDocRef.id,
      createdAt: nowStr,
      updatedAt: nowStr,
    };

    try {
      await setDoc(newDocRef, cleanUndefined(fullRecord));
      return newDocRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studios/${studioId}/payroll/${newDocRef.id}`);
      throw error;
    }
  },

  update: async (id: string, record: Partial<SalaryRecord>): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'payroll', id);
    try {
      await updateDoc(docRef, cleanUndefined({
        ...record,
        updatedAt: new Date().toISOString()
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/payroll/${id}`);
      throw error;
    }
  },

  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'payroll', id);
    try {
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studios/${studioId}/payroll/${id}`);
      throw error;
    }
  }
};

// ==========================================
// 8D. LEAVES SERVICE
// ==========================================

export const dbLeaves = {
  subscribe: (callback: (leaves: LeaveRequest[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'leaves');
    const q = query(colRef, orderBy('appliedOn', 'desc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const leaves: LeaveRequest[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          leaves.push({ id: doc.id, ...doc.data() } as LeaveRequest);
        });
        callback(leaves);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/leaves`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  add: async (leave: Omit<LeaveRequest, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'leaves');
    const newDocRef = doc(colRef);
    const nowStr = new Date().toISOString();
    const fullLeave: LeaveRequest = {
      ...leave,
      id: newDocRef.id,
      createdAt: nowStr,
      updatedAt: nowStr,
    };

    try {
      await setDoc(newDocRef, cleanUndefined(fullLeave));
      return newDocRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studios/${studioId}/leaves/${newDocRef.id}`);
      throw error;
    }
  },

  update: async (id: string, leave: Partial<LeaveRequest>): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'leaves', id);
    try {
      await updateDoc(docRef, cleanUndefined({
        ...leave,
        updatedAt: new Date().toISOString()
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/leaves/${id}`);
      throw error;
    }
  },

  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'leaves', id);
    try {
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studios/${studioId}/leaves/${id}`);
      throw error;
    }
  }
};

// ==========================================
// 8E. EMPLOYEE JOB ASSIGNMENTS SERVICE
// ==========================================

export const dbEmployeeJobs = {
  subscribe: (callback: (jobs: EmployeeJobAssignment[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'employee_jobs');
    const q = query(colRef, orderBy('dueDate', 'asc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const jobs: EmployeeJobAssignment[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          jobs.push({ id: doc.id, ...doc.data() } as EmployeeJobAssignment);
        });
        callback(jobs);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/employee_jobs`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  add: async (job: Omit<EmployeeJobAssignment, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'employee_jobs');
    const newDocRef = doc(colRef);
    const nowStr = new Date().toISOString();
    const fullJob: EmployeeJobAssignment = {
      ...job,
      id: newDocRef.id,
      createdAt: nowStr,
      updatedAt: nowStr,
    };

    try {
      await setDoc(newDocRef, cleanUndefined(fullJob));
      return newDocRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studios/${studioId}/employee_jobs/${newDocRef.id}`);
      throw error;
    }
  },

  update: async (id: string, job: Partial<EmployeeJobAssignment>): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'employee_jobs', id);
    try {
      await updateDoc(docRef, cleanUndefined({
        ...job,
        updatedAt: new Date().toISOString()
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/employee_jobs/${id}`);
      throw error;
    }
  },

  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'employee_jobs', id);
    try {
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studios/${studioId}/employee_jobs/${id}`);
      throw error;
    }
  }
};

// ==========================================
// 9. CALENDAR SERVICE
// ==========================================

export const dbCalendar = {
  subscribe: (callback: (items: CalendarItem[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'calendar');
    const q = query(colRef, orderBy('date', 'asc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const items: CalendarItem[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          items.push({ id: doc.id, ...doc.data() } as CalendarItem);
        });
        callback(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/calendar`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  add: async (item: Omit<CalendarItem, 'id'>): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'calendar');
    const newDocRef = doc(colRef);
    const fullItem: CalendarItem = {
      ...item,
      id: newDocRef.id,
      createdAt: new Date().toISOString(),
    };

    try {
      await setDoc(newDocRef, cleanUndefined(fullItem));
      return newDocRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studios/${studioId}/calendar/${newDocRef.id}`);
      throw error;
    }
  },

  update: async (id: string, item: Partial<CalendarItem>): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'calendar', id);
    try {
      await updateDoc(docRef, cleanUndefined({ ...item }));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/calendar/${id}`);
      throw error;
    }
  },

  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'calendar', id);
    try {
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studios/${studioId}/calendar/${id}`);
      throw error;
    }
  }
};

// ==========================================
// 10. INQUIRIES SERVICE
// ==========================================

export const dbInquiries = {
  subscribe: (callback: (inquiries: Inquiry[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'inquiries');
    const q = query(colRef, orderBy('createdAt', 'desc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const inquiries: Inquiry[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          inquiries.push({ id: doc.id, ...doc.data() } as Inquiry);
        });
        callback(inquiries);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/inquiries`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  add: async (inquiry: Omit<Inquiry, 'id' | 'createdAt' | 'updatedAt' | 'inquiryNumber'> & { inquiryNumber?: string }): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'inquiries');
    const newDocRef = doc(colRef);
    const now = new Date().toISOString();
    const inquiryNum = inquiry.inquiryNumber || `INQ-${Math.floor(1000 + Math.random() * 9000)}`;

    const fullInquiry: Inquiry = {
      ...inquiry,
      id: newDocRef.id,
      inquiryNumber: inquiryNum,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await setDoc(newDocRef, cleanUndefined(fullInquiry));
      return newDocRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studios/${studioId}/inquiries/${newDocRef.id}`);
      throw error;
    }
  },

  update: async (id: string, inquiry: Partial<Inquiry>): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'inquiries', id);
    try {
      await updateDoc(docRef, cleanUndefined({
        ...inquiry,
        updatedAt: new Date().toISOString(),
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/inquiries/${id}`);
      throw error;
    }
  },

  updateStatus: async (
    id: string,
    newStatus: InquiryStatus,
    updatedBy: string = 'Studio Admin',
    notes?: string,
    extraFields?: Partial<Inquiry>
  ): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'inquiries', id);
    const now = new Date().toISOString();
    try {
      const snap = await getDoc(docRef);
      const existingData = snap.exists() ? (snap.data() as Inquiry) : null;
      const fromStatus = existingData?.status;
      const history = existingData?.history ? [...existingData.history] : [];

      const historyEntry: StatusHistoryItem = {
        id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        fromStatus,
        toStatus: newStatus,
        timestamp: now,
        updatedBy,
        notes,
      };
      history.push(historyEntry);

      const updates: Partial<Inquiry> = {
        status: newStatus,
        updatedAt: now,
        updatedBy,
        history,
        ...extraFields,
      };

      if ((newStatus === 'follow_up' || newStatus === 'contact_later') && !updates.followUpDate && !existingData?.followUpDate) {
        const d = new Date();
        d.setDate(d.getDate() + 2);
        updates.followUpDate = d.toISOString().split('T')[0];
      }

      if (newStatus === 'contacted' && !existingData?.contactedAt) {
        updates.contactedAt = now;
      }

      if (newStatus === 'viewed' && !existingData?.viewedAt) {
        updates.viewedAt = now;
      }

      await updateDoc(docRef, cleanUndefined(updates));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/inquiries/${id}`);
      throw error;
    }
  },

  markViewed: async (id: string, updatedBy: string = 'Studio Admin'): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'inquiries', id);
    const now = new Date().toISOString();
    try {
      const snap = await getDoc(docRef);
      if (!snap.exists()) return;
      const existing = snap.data() as Inquiry;
      if (existing.status !== 'new' && existing.status !== 'new_inquiry') return;
      const history = existing.history ? [...existing.history] : [];
      history.push({
        id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        fromStatus: existing.status,
        toStatus: 'viewed',
        timestamp: now,
        updatedBy,
        notes: 'Inquiry opened by studio admin',
      });
      await updateDoc(docRef, cleanUndefined({
        status: 'viewed',
        viewedAt: now,
        updatedAt: now,
        updatedBy,
        history,
      }));
    } catch (error) {
      console.warn('Could not mark inquiry viewed:', error);
    }
  },

  addInternalNote: async (id: string, text: string, author: string = 'Studio Admin'): Promise<InquiryInternalNote> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'inquiries', id);
    const now = new Date().toISOString();
    const note: InquiryInternalNote = {
      id: `note-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      text: text.trim(),
      author,
      createdAt: now,
    };
    try {
      const snap = await getDoc(docRef);
      const existing = snap.exists() ? (snap.data() as Inquiry) : null;
      const notes = existing?.internalNotes ? [note, ...existing.internalNotes] : [note];
      await updateDoc(docRef, cleanUndefined({
        internalNotes: notes,
        updatedAt: now,
        updatedBy: author,
      }));
      return note;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/inquiries/${id}`);
      throw error;
    }
  },

  scheduleFollowUp: async (
    id: string,
    payload: {
      date: string;
      time?: string;
      notes: string;
      channel?: 'call' | 'whatsapp' | 'email' | 'visit' | 'other';
      status?: InquiryStatus;
      createdBy?: string;
    }
  ): Promise<FollowUpLog> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'inquiries', id);
    const now = new Date().toISOString();
    const author = payload.createdBy || 'Studio Admin';
    const logItem: FollowUpLog = {
      id: `fu-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      date: payload.date,
      time: payload.time || '',
      notes: payload.notes.trim(),
      channel: payload.channel || 'call',
      status: payload.status || 'contact_later',
      completed: false,
      createdBy: author,
      loggedAt: now,
    };
    try {
      const snap = await getDoc(docRef);
      const existing = snap.exists() ? (snap.data() as Inquiry) : null;
      const timeline = existing?.followUpTimeline ? [logItem, ...existing.followUpTimeline] : [logItem];
      const updates: Partial<Inquiry> = {
        followUpDate: payload.date,
        followUpTime: payload.time || '',
        followUpNotes: payload.notes.trim(),
        followUpTimeline: timeline,
        updatedAt: now,
        updatedBy: author,
      };
      if (payload.status && payload.status !== existing?.status) {
        updates.status = payload.status;
        const history = existing?.history ? [...existing.history] : [];
        history.push({
          id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          fromStatus: existing?.status,
          toStatus: payload.status,
          timestamp: now,
          updatedBy: author,
          notes: `Follow-up scheduled for ${payload.date}${payload.time ? ` at ${payload.time}` : ''}: ${payload.notes.trim()}`,
        });
        updates.history = history;
      }
      await updateDoc(docRef, cleanUndefined(updates));
      return logItem;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/inquiries/${id}`);
      throw error;
    }
  },

  completeFollowUp: async (id: string, followUpId: string, updatedBy: string = 'Studio Admin'): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'inquiries', id);
    const now = new Date().toISOString();
    try {
      const snap = await getDoc(docRef);
      if (!snap.exists()) return;
      const existing = snap.data() as Inquiry;
      const updatedTimeline = (existing.followUpTimeline || []).map((item) =>
        item.id === followUpId ? { ...item, completed: true, completedAt: now } : item
      );
      const nextOpen = updatedTimeline
        .filter((item) => !item.completed && item.date)
        .sort((a, b) => a.date.localeCompare(b.date))[0];
      await updateDoc(docRef, cleanUndefined({
        followUpTimeline: updatedTimeline,
        followUpDate: nextOpen ? nextOpen.date : '',
        followUpTime: nextOpen ? nextOpen.time || '' : '',
        updatedAt: now,
        updatedBy,
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/inquiries/${id}`);
      throw error;
    }
  },

  convertToBooking: async (
    inquiry: Inquiry,
    options: {
      totalAmount: number;
      advancePaid?: number;
      deliveryDate?: string;
      updatedBy?: string;
      existingCustomers?: Customer[];
    }
  ): Promise<{ bookingId: string; customerId: string }> => {
    const studioId = getStudioIdOrThrow();
    const now = new Date().toISOString();
    const updatedBy = options.updatedBy || 'Studio Admin';

    // Reuse existing customer if phone matches, otherwise create a new Customer record
    const cleanMobile = cleanPhoneDigits(inquiry.mobileNumber).slice(-10);
    const matchedCustomer = (options.existingCustomers || []).find(
      (c) => cleanPhoneDigits(c.phone).slice(-10) === cleanMobile && cleanMobile.length >= 10
    );

    let customerId = matchedCustomer?.id || '';
    if (!customerId) {
      customerId = await dbCustomers.add({
        name: inquiry.customerName.trim(),
        phone: inquiry.mobileNumber.trim(),
        whatsappNumber: inquiry.whatsappNumber?.trim() || inquiry.mobileNumber.trim(),
        email: inquiry.email?.trim() || '',
        address: inquiry.address?.trim() || inquiry.venue?.trim() || '',
        notes: `Converted from Inquiry ${inquiry.inquiryNumber}`,
      });
    }

    const totalAmount = Math.max(0, roundCurrency(options.totalAmount || inquiry.selectedPackagePrice || inquiry.budget || 0));
    const advancePaid = Math.max(0, Math.min(totalAmount, roundCurrency(options.advancePaid || 0)));
    const balanceDue = roundCurrency(Math.max(0, totalAmount - advancePaid));
    const eventDate = inquiry.eventDate || new Date().toISOString().split('T')[0];
    const deliveryDate = options.deliveryDate || eventDate;

    const servicesList = (inquiry.interestedServices || []).join(', ');
    const subType = inquiry.selectedPackageName
      ? `${inquiry.eventType} — ${inquiry.selectedPackageName}`
      : inquiry.eventType || 'Studio Event';

    const bookingId = await dbBookings.add({
      customerId,
      customerName: inquiry.customerName.trim(),
      customerPhone: inquiry.mobileNumber.trim(),
      jobType: (inquiry.eventCategory || inquiry.eventType || '').toLowerCase().includes('print')
        ? 'printing_press'
        : 'studio_shoot',
      subType,
      description: [
        `Converted from Inquiry ${inquiry.inquiryNumber} (${normalizeInquirySource(inquiry.source).toUpperCase()}).`,
        servicesList ? `Services: ${servicesList}.` : '',
        inquiry.notes ? `Requirements: ${inquiry.notes}` : '',
      ]
        .filter(Boolean)
        .join(' '),
      bookingDate: new Date().toISOString().split('T')[0],
      deliveryDate,
      status: 'pending',
      totalAmount,
      advancePaid,
      balanceDue,
      paymentStatus: advancePaid >= totalAmount && totalAmount > 0 ? 'paid' : advancePaid > 0 ? 'advance_received' : 'unpaid',
      notes: `Inquiry Ref: ${inquiry.inquiryNumber}${inquiry.venue ? ` | Venue: ${inquiry.venue}` : ''}`,
      requirements: {
        eventType: inquiry.eventType || 'Event Shoot',
        eventDate,
        eventTime: inquiry.eventTime || '',
        venue: inquiry.venue || inquiry.address || '',
        numberOfDays: 1,
        numberOfCameras: 1,
        droneRequired: servicesList.toLowerCase().includes('drone'),
        ledWallRequired: servicesList.toLowerCase().includes('led'),
        craneRequired: servicesList.toLowerCase().includes('crane') || servicesList.toLowerCase().includes('jib'),
        liveStreamingRequired: servicesList.toLowerCase().includes('stream'),
        photoEditingRequired: true,
        albumDesignRequired: servicesList.toLowerCase().includes('album'),
        albumPrintingRequired: servicesList.toLowerCase().includes('print') || servicesList.toLowerCase().includes('album'),
        videoEditingRequired: servicesList.toLowerCase().includes('video') || servicesList.toLowerCase().includes('cinematic'),
        highlightReelRequired: servicesList.toLowerCase().includes('reel') || servicesList.toLowerCase().includes('highlight'),
        requiredDeliveryDate: deliveryDate,
        specialInstructions: inquiry.notes || '',
      },
      updatedBy,
    });

    await dbInquiries.updateStatus(
      inquiry.id,
      'confirmed',
      updatedBy,
      `Converted to Booking (${bookingId})`,
      {
        convertedBookingId: bookingId,
        contactedAt: inquiry.contactedAt || now,
      }
    );

    return { bookingId, customerId };
  },

  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'inquiries', id);
    try {
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studios/${studioId}/inquiries/${id}`);
      throw error;
    }
  },
};

// ==========================================
// 10b. PUBLIC STUDIO CATALOG & PUBLIC INQUIRY SUBMISSION
// ==========================================

function safePublicImageUrl(url?: string, maxLen = 120000): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > maxLen) return undefined;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('data:image/')) {
    return trimmed;
  }
  return undefined;
}

export const dbPublicCatalog = {
  sync: async (
    studioId: string,
    studioProfile: any,
    categories: ServiceCategory[],
    services: StudioService[],
    packages: StudioPackage[]
  ): Promise<void> => {
    if (!studioId || studioId === 'admin') return;
    const now = new Date().toISOString();

    const publicCategories: PublicCatalogCategory[] = categories
      .filter((c) => c.status !== 'Inactive')
      .map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description || '',
        displayOrder: Number(c.displayOrder || 0),
      }))
      .sort((a, b) => a.displayOrder - b.displayOrder);

    const publicServices: PublicCatalogService[] = services
      .filter((s) => s.status !== 'archived' && s.isAvailable !== false)
      .map((s) => ({
        id: s.id,
        name: s.name,
        categoryId: s.categoryId || '',
        categoryName: s.categoryName || 'General',
        shortDescription: s.shortDescription || '',
        fullDescription: s.fullDescription || '',
        basePrice: Number(s.sellingCost ?? s.basePrice ?? 0),
        sellingCost: Number(s.sellingCost ?? s.basePrice ?? 0),
        unit: s.unit || '',
        isFeatured: Boolean(s.isFeatured),
        popularBadge: Boolean(s.popularBadge),
      }));

    const publicPackages: PublicCatalogPackage[] = packages.map((p) => ({
      id: p.id,
      packageName: p.packageName,
      description: p.description || '',
      packagePrice: Number(p.packagePrice || 0),
      discount: Number(p.discount || 0),
      coverPhoto: safePublicImageUrl(p.coverPhoto, 90000),
      includedServices: (p.includedServices || []).map((item) => ({
        serviceId: item.serviceId || '',
        serviceName: item.serviceName || '',
        quantity: Number(item.quantity || 1),
        variantName: item.variantName || '',
        unitPrice: Number(item.unitPrice || 0),
      })),
    }));

    const studioName = resolveStudioDisplayName(studioProfile) || 'Lens Master Studio';
    let payload: PublicStudioCatalog = {
      studioId,
      studioName,
      tagline: (studioProfile?.tagline || 'Photography, Cinematography & Printing Studio').toString().slice(0, 140),
      logoUrl: safePublicImageUrl(studioProfile?.studioLogo, 90000),
      phone: (studioProfile?.phone || studioProfile?.mobile || studioProfile?.mobileNumber || '').toString().slice(0, 24),
      whatsapp: (studioProfile?.whatsapp || studioProfile?.whatsappNumber || studioProfile?.phone || studioProfile?.mobile || '').toString().slice(0, 24),
      email: (studioProfile?.email || studioProfile?.ownerEmail || '').toString().slice(0, 140),
      address: (studioProfile?.address || '').toString().slice(0, 280),
      city: (studioProfile?.city || '').toString().slice(0, 80),
      categories: publicCategories,
      services: publicServices,
      packages: publicPackages,
      updatedAt: now,
    };

    // Guard against Firestore's 1 MiB document size limit caused by many inline base64 cover photos
    const cleanedPayload = cleanUndefined(payload);
    if (JSON.stringify(cleanedPayload).length > 750000) {
      payload = {
        ...payload,
        packages: publicPackages.map((pkg) => ({
          ...pkg,
          coverPhoto: pkg.coverPhoto && pkg.coverPhoto.startsWith('data:image/') ? undefined : pkg.coverPhoto,
        })),
      };
    }
    const finalPayload = cleanUndefined(payload);
    if (JSON.stringify(finalPayload).length > 850000) {
      finalPayload.logoUrl =
        finalPayload.logoUrl && String(finalPayload.logoUrl).startsWith('data:image/')
          ? undefined
          : finalPayload.logoUrl;
    }

    const docRef = doc(db, 'public_catalog', studioId);
    await setDoc(docRef, cleanUndefined(finalPayload));
  },

  getPublic: async (studioId: string): Promise<PublicStudioCatalog | null> => {
    if (!db || !studioId) return null;
    try {
      const snap = await getDoc(doc(db, 'public_catalog', studioId));
      if (!snap.exists()) return null;
      return snap.data() as PublicStudioCatalog;
    } catch (error) {
      console.error('Failed to load public catalog:', error);
      throw error;
    }
  },

  subscribePublic: (
    studioId: string,
    callback: (catalog: PublicStudioCatalog | null) => void,
    onError?: (err: Error) => void
  ) => {
    if (!db || !studioId) {
      callback(null);
      return () => {};
    }
    const docRef = doc(db, 'public_catalog', studioId);
    return onSnapshot(
      docRef,
      (snap) => {
        callback(snap.exists() ? (snap.data() as PublicStudioCatalog) : null);
      },
      (err) => {
        console.error('Public catalog listener error:', err);
        if (onError) onError(err instanceof Error ? err : new Error(String(err)));
      }
    );
  },
};

export interface PublicInquirySubmissionInput {
  customerName: string;
  mobileNumber: string;
  whatsappNumber?: string;
  email?: string;
  address?: string;
  eventCategory: string;
  eventType: string;
  eventDate: string;
  eventTime?: string;
  venue?: string;
  source: string;
  sourceDetail?: string;
  budget?: number;
  notes?: string;
  interestedServices?: string[];
  selectedPackageId?: string;
  selectedPackageName?: string;
  selectedPackagePrice?: number;
  selectedPackageDeliverables?: string[];
  customRequirement?: boolean;
  preferredContactMethod?: 'call' | 'whatsapp' | 'email' | 'any';
  preferredContactTime?: string;
  attachments?: InquiryAttachment[];
  clientSubmissionToken?: string;
}

export const dbPublicInquiries = {
  submit: async (
    studioId: string,
    input: PublicInquirySubmissionInput
  ): Promise<{ id: string; inquiryNumber: string; submittedAt: string }> => {
    if (!db) throw new Error('Database connection is unavailable. Please try again later.');
    if (!studioId || !/^[a-zA-Z0-9_-]{3,128}$/.test(studioId)) {
      throw new Error('Invalid studio inquiry link.');
    }
    const name = (input.customerName || '').trim();
    if (name.length < 2) throw new Error('Please enter your full name.');
    const phoneCheck = validateMobileNumber(input.mobileNumber);
    if (!phoneCheck.valid) throw new Error(phoneCheck.error || 'Please enter a valid mobile number.');

    const colRef = collection(db, 'studios', studioId, 'inquiries');
    const newDocRef = doc(colRef);
    const now = new Date().toISOString();
    const inquiryDate = now.split('T')[0];
    const inquiryNumber = generateInquiryNumber(new Date());

    const allowedSources = ['qr', 'instagram', 'whatsapp', 'facebook', 'website', 'direct'];
    const normalizedSrc = normalizeInquirySource(input.source);
    const safeSource = allowedSources.includes(normalizedSrc) ? normalizedSrc : 'direct';

    const safeAttachments = (input.attachments || [])
      .slice(0, 3)
      .filter((a) => a && typeof a.url === 'string' && a.url.length <= 220000)
      .map((a) => ({
        id: (a.id || `att-${Date.now()}`).slice(0, 60),
        name: (a.name || 'reference.jpg').slice(0, 120),
        url: a.url,
        type: (a.type || 'image/jpeg').slice(0, 60),
        size: (a.size || '').slice(0, 32),
        uploadedAt: a.uploadedAt || now,
      }));

    // Normalize mobile number so it always satisfies firestore.rules ^[+0-9\s\-]{10,20}$
    const normalizedMobile = input.mobileNumber
      .trim()
      .replace(/[^+0-9\s-]/g, '')
      .replace(/(?!^)\+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 20);

    // Strict allowlisted keys matching firestore.rules isValidPublicInquiryCreate
    const docPayload: Record<string, any> = {
      id: newDocRef.id,
      studioId,
      inquiryNumber,
      inquiryDate,
      customerName: name.slice(0, 120),
      mobileNumber: normalizedMobile.length >= 10 ? normalizedMobile : phoneCheck.digits.slice(0, 20),
      eventType: (input.eventType || input.eventCategory || 'Photography Inquiry').trim().slice(0, 120),
      eventDate: (input.eventDate || '').trim().slice(0, 20),
      source: safeSource,
      status: 'new',
      submittedFromPublic: true,
      history: [
        {
          id: `hist-${Date.now()}`,
          toStatus: 'new',
          timestamp: now,
          updatedBy: 'Public Inquiry Form',
          notes: `Submitted via ${safeSource.toUpperCase()} inquiry link`,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    if (input.whatsappNumber?.trim()) docPayload.whatsappNumber = input.whatsappNumber.trim().slice(0, 20);
    if (input.email?.trim()) docPayload.email = input.email.trim().slice(0, 160);
    if (input.address?.trim()) docPayload.address = input.address.trim().slice(0, 300);
    if (input.eventCategory?.trim()) docPayload.eventCategory = input.eventCategory.trim().slice(0, 120);
    if (input.eventTime?.trim()) docPayload.eventTime = input.eventTime.trim().slice(0, 30);
    if (input.venue?.trim()) docPayload.venue = input.venue.trim().slice(0, 240);
    if (input.sourceDetail?.trim()) docPayload.sourceDetail = input.sourceDetail.trim().slice(0, 120);
    if (typeof input.budget === 'number' && Number.isFinite(input.budget) && input.budget >= 0) {
      docPayload.budget = Math.min(100000000, Math.round(input.budget));
    }
    if (input.notes?.trim()) docPayload.notes = input.notes.trim().slice(0, 3000);
    if (Array.isArray(input.interestedServices) && input.interestedServices.length > 0) {
      docPayload.interestedServices = input.interestedServices
        .filter((s) => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 30)
        .map((s) => s.trim().slice(0, 100));
    }
    if (input.selectedPackageId?.trim()) docPayload.selectedPackageId = input.selectedPackageId.trim().slice(0, 128);
    if (input.selectedPackageName?.trim()) docPayload.selectedPackageName = input.selectedPackageName.trim().slice(0, 180);
    if (typeof input.selectedPackagePrice === 'number' && Number.isFinite(input.selectedPackagePrice) && input.selectedPackagePrice >= 0) {
      docPayload.selectedPackagePrice = Math.min(100000000, Math.round(input.selectedPackagePrice));
    }
    if (Array.isArray(input.selectedPackageDeliverables) && input.selectedPackageDeliverables.length > 0) {
      docPayload.selectedPackageDeliverables = input.selectedPackageDeliverables
        .filter((d) => typeof d === 'string' && d.trim().length > 0)
        .slice(0, 40)
        .map((d) => d.trim().slice(0, 120));
    }
    if (typeof input.customRequirement === 'boolean') docPayload.customRequirement = input.customRequirement;
    if (input.preferredContactMethod && ['call', 'whatsapp', 'email', 'any'].includes(input.preferredContactMethod)) {
      docPayload.preferredContactMethod = input.preferredContactMethod;
    }
    if (input.preferredContactTime?.trim()) docPayload.preferredContactTime = input.preferredContactTime.trim().slice(0, 80);
    if (safeAttachments.length > 0) docPayload.attachments = safeAttachments;
    if (input.clientSubmissionToken?.trim()) docPayload.clientSubmissionToken = input.clientSubmissionToken.trim().slice(0, 120);

    await setDoc(newDocRef, cleanUndefined(docPayload));
    return { id: newDocRef.id, inquiryNumber, submittedAt: now };
  },
};

// ==========================================
// 11. QUOTATIONS SERVICE
// ==========================================

export const dbQuotations = {
  subscribe: (callback: (quotations: Quotation[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'quotations');
    const q = query(colRef, orderBy('createdAt', 'desc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const quotations: Quotation[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          quotations.push({ id: doc.id, ...doc.data() } as Quotation);
        });
        callback(quotations);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/quotations`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  add: async (quotation: Omit<Quotation, 'id' | 'createdAt' | 'updatedAt' | 'quotationNumber'> & { quotationNumber?: string }): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'quotations');
    const newDocRef = doc(colRef);
    const now = new Date().toISOString();

    let quoNum = quotation.quotationNumber;
    if (!quoNum) {
      try {
        const snap = await getDocs(colRef);
        let maxNum = 1000;
        const existingNumbers = new Set<string>();
        snap.forEach((d) => {
          if (d.id === '_init') return;
          const numStr = (d.data() as Quotation).quotationNumber;
          if (numStr) {
            existingNumbers.add(numStr);
            const match = numStr.match(/QUO-(\d+)/i);
            if (match) {
              const n = parseInt(match[1], 10);
              if (!isNaN(n) && n > maxNum && n < 999999) {
                maxNum = n;
              }
            }
          }
        });
        let candidate = `QUO-${maxNum + 1}`;
        let offset = 2;
        while (existingNumbers.has(candidate)) {
          candidate = `QUO-${maxNum + offset}`;
          offset++;
        }
        quoNum = candidate;
      } catch {
        quoNum = `QUO-${Date.now().toString().slice(-6)}`;
      }
    }

    const initialHistory: StatusHistoryItem[] =
      quotation.history && quotation.history.length > 0
        ? quotation.history
        : [
            {
              id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              toStatus: quotation.status || 'draft',
              timestamp: now,
              updatedBy: quotation.updatedBy || 'Studio Admin',
              notes: 'Quotation created',
            },
          ];

    const fullQuotation: Quotation = {
      ...quotation,
      id: newDocRef.id,
      quotationNumber: quoNum,
      history: initialHistory,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await setDoc(newDocRef, cleanUndefined(fullQuotation));
      return newDocRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studios/${studioId}/quotations/${newDocRef.id}`);
      throw error;
    }
  },

  update: async (id: string, quotation: Partial<Quotation>): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'quotations', id);
    try {
      await updateDoc(docRef, cleanUndefined({
        ...quotation,
        updatedAt: new Date().toISOString(),
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/quotations/${id}`);
      throw error;
    }
  },

  updateStatus: async (
    id: string,
    newStatus: QuotationStatus,
    updatedBy: string = 'Studio Admin',
    notes?: string,
    extraFields?: Partial<Quotation>
  ): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'quotations', id);
    const now = new Date().toISOString();
    try {
      const snap = await getDoc(docRef);
      const existingData = snap.exists() ? (snap.data() as Quotation) : null;
      const fromStatus = existingData?.status;
      const history = existingData?.history ? [...existingData.history] : [];

      const historyEntry: StatusHistoryItem = {
        id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        fromStatus,
        toStatus: newStatus,
        timestamp: now,
        updatedBy,
        notes,
      };
      history.push(historyEntry);

      const updates: Partial<Quotation> = {
        status: newStatus,
        updatedAt: now,
        updatedBy,
        history,
        ...extraFields,
      };

      await updateDoc(docRef, cleanUndefined(updates));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/quotations/${id}`);
      throw error;
    }
  },

  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'quotations', id);
    try {
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studios/${studioId}/quotations/${id}`);
      throw error;
    }
  },
};

// ==========================================
// 12. WORK ORDERS SERVICE
// ==========================================

export const dbOrders = {
  subscribe: (callback: (orders: WorkOrder[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'orders');
    const q = query(colRef, orderBy('createdAt', 'desc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const orders: WorkOrder[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          orders.push({ id: doc.id, ...doc.data() } as WorkOrder);
        });
        callback(orders);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/orders`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  add: async (order: Omit<WorkOrder, 'id' | 'createdAt' | 'updatedAt' | 'orderNumber'> & { orderNumber?: string }): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'orders');
    const newDocRef = doc(colRef);
    const now = new Date().toISOString();
    const orderNum = order.orderNumber || `WO-${Math.floor(1000 + Math.random() * 9000)}`;

    const fullOrder: WorkOrder = {
      ...order,
      id: newDocRef.id,
      orderNumber: orderNum,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await setDoc(newDocRef, cleanUndefined(fullOrder));
      return newDocRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studios/${studioId}/orders/${newDocRef.id}`);
      throw error;
    }
  },

  update: async (id: string, order: Partial<WorkOrder>): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'orders', id);
    try {
      await updateDoc(docRef, cleanUndefined({
        ...order,
        updatedAt: new Date().toISOString(),
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/orders/${id}`);
      throw error;
    }
  },

  updateStatus: async (
    id: string,
    newStatus: any,
    updatedBy: string = 'Studio Admin',
    notes?: string,
    extraFields?: Partial<WorkOrder>
  ): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'orders', id);
    const now = new Date().toISOString();
    try {
      const snap = await getDoc(docRef);
      const existingData = snap.exists() ? (snap.data() as WorkOrder) : null;
      const fromStatus = existingData?.status;
      const history = existingData?.history ? [...existingData.history] : [];

      const historyEntry: StatusHistoryItem = {
        id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        fromStatus,
        toStatus: newStatus,
        timestamp: now,
        updatedBy,
        notes,
      };
      history.push(historyEntry);

      const updates: Partial<WorkOrder> = {
        status: newStatus,
        updatedAt: now,
        updatedBy,
        history,
        ...extraFields,
      };

      await updateDoc(docRef, cleanUndefined(updates));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/orders/${id}`);
      throw error;
    }
  },

  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'orders', id);
    try {
      await deleteDoc(docRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studios/${studioId}/orders/${id}`);
      throw error;
    }
  },
};

// ==========================================
// 13. PAYMENTS SERVICE
// ==========================================

export const dbPayments = {
  subscribe: (callback: (payments: PaymentRecord[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'payments');
    const q = query(colRef, orderBy('createdAt', 'desc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const payments: PaymentRecord[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          payments.push({ id: doc.id, ...doc.data() } as PaymentRecord);
        });
        callback(payments);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/payments`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  add: async (payment: Omit<PaymentRecord, 'id' | 'createdAt'>): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'payments');
    const newDocRef = doc(colRef);
    const now = new Date().toISOString();

    const fullPayment: PaymentRecord = {
      ...payment,
      id: newDocRef.id,
      createdAt: now,
    };

    try {
      await setDoc(newDocRef, cleanUndefined(fullPayment));
      return newDocRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `studios/${studioId}/payments/${newDocRef.id}`);
      throw error;
    }
  },

  updateStatus: async (
    id: string,
    newStatus: any,
    updatedBy: string = 'Studio Admin',
    notes?: string,
    extraFields?: Partial<PaymentRecord>
  ): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'payments', id);
    const now = new Date().toISOString();
    try {
      const snap = await getDoc(docRef);
      const existingData = snap.exists() ? (snap.data() as PaymentRecord) : null;
      const fromStatus = existingData?.status || existingData?.paymentType;
      const history = existingData?.history ? [...existingData.history] : [];

      const historyEntry: StatusHistoryItem = {
        id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        fromStatus,
        toStatus: newStatus,
        timestamp: now,
        updatedBy,
        notes,
      };
      history.push(historyEntry);

      const updates: Partial<PaymentRecord> = {
        status: newStatus,
        updatedBy,
        history,
        ...extraFields,
      };

      await updateDoc(docRef, cleanUndefined(updates));
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `studios/${studioId}/payments/${id}`);
      throw error;
    }
  },

  /**
   * Atomically collects a payment against a booking/order:
   * - Validates positive amount and prevents over-collection above remaining balance.
   * - Guards against duplicate idempotencyKey and duplicate non-empty UTR/transactionRef within the studio.
   * - Writes a separate PaymentRecord under studios/{studioId}/payments/{id}.
   * - Updates booking advancePaid, balanceDue, paymentStatus, and appends a status history entry.
   * - Syncs any linked non-cancelled invoice for the same bookingId.
   */
  collectBookingPayment: async (input: {
    bookingId: string;
    amount: number;
    paymentDate: string;
    paymentMethod: PaymentMethod;
    transactionRef?: string;
    notes?: string;
    collectedBy?: string;
    idempotencyKey?: string;
  }): Promise<PaymentRecord> => {
    const studioId = getStudioIdOrThrow();
    const collectedAmount = roundCurrency(input.amount);
    if (!Number.isFinite(collectedAmount) || collectedAmount <= 0) {
      throw new Error('Payment amount must be greater than ₹0.');
    }

    const cleanTxRef = (input.transactionRef || '').trim();
    const cleanNotes = (input.notes || '').trim();
    const cleanDate = (input.paymentDate || new Date().toISOString().split('T')[0]).trim();
    const cleanIdempotencyKey = (input.idempotencyKey || '').trim();
    const collectedByName =
      (input.collectedBy || '').trim() ||
      auth.currentUser?.displayName ||
      auth.currentUser?.email ||
      'Studio Admin';
    const collectedByUid = auth.currentUser?.uid || '';

    const paymentsColRef = collection(db, 'studios', studioId, 'payments');

    // Duplicate prevention checks (idempotency key + non-empty UTR/Transaction ID)
    try {
      if (cleanIdempotencyKey) {
        const dupKeySnap = await getDocs(
          query(paymentsColRef, where('idempotencyKey', '==', cleanIdempotencyKey))
        );
        if (!dupKeySnap.empty) {
          throw new Error('This payment was already recorded. Duplicate transaction blocked.');
        }
      }

      if (cleanTxRef) {
        const dupRefSnap = await getDocs(
          query(paymentsColRef, where('transactionRef', '==', cleanTxRef))
        );
        if (!dupRefSnap.empty) {
          const existing = dupRefSnap.docs[0].data() as PaymentRecord;
          if (existing.status !== 'refund') {
            throw new Error(`Transaction ID / UTR "${cleanTxRef}" is already recorded under receipt ${existing.receiptNumber || existing.id.slice(0, 6).toUpperCase()}.`);
          }
        }
      }

      // Count existing non-refund transactions for this booking to accurately classify Advance vs Partial
      const existingBookingPaysSnap = await getDocs(
        query(paymentsColRef, where('bookingId', '==', input.bookingId))
      );
      const existingValidPayments = existingBookingPaysSnap.docs
        .map((d) => ({ id: d.id, ...d.data() } as PaymentRecord))
        .filter((p) => p.status !== 'refund' && (Number(p.amount) || 0) > 0);
      const existingTxTotal = roundCurrency(
        existingValidPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
      );

      // Find linked invoices to sync inside the transaction
      const invoicesColRef = collection(db, 'studios', studioId, 'invoices');
      const linkedInvSnap = await getDocs(
        query(invoicesColRef, where('bookingId', '==', input.bookingId))
      );
      const linkedInvoiceRefs = linkedInvSnap.docs
        .filter((d) => (d.data() as Invoice).paymentStatus !== 'cancelled')
        .map((d) => d.ref);

      const bookingRef = doc(db, 'studios', studioId, 'bookings', input.bookingId);
      const paymentDocRef = doc(paymentsColRef);
      const now = new Date().toISOString();
      const receiptNumber = generateReceiptNumber(cleanDate);

      const createdRecord = await runTransaction(db, async (tx) => {
        const bookingSnap = await tx.get(bookingRef);
        if (!bookingSnap.exists()) {
          throw new Error('Booking / Order record not found.');
        }
        const bookingData = { id: bookingSnap.id, ...bookingSnap.data() } as Booking;
        if (bookingData.status === 'cancelled') {
          throw new Error('Cannot collect payment for a cancelled booking.');
        }

        // Read linked invoices first (Firestore requires all reads before writes)
        const invoiceSnaps = await Promise.all(linkedInvoiceRefs.map((ref) => tx.get(ref)));

        const totalAmount = Math.max(0, roundCurrency(bookingData.totalAmount));
        const previousPaid = Math.max(
          Math.max(0, roundCurrency(bookingData.advancePaid)),
          existingTxTotal
        );
        const previousBalance = Math.max(0, roundCurrency(totalAmount - previousPaid));

        if (previousBalance <= 0) {
          throw new Error('This order is already fully paid.');
        }
        if (collectedAmount > previousBalance + 0.001) {
          throw new Error(
            `Amount ₹${collectedAmount.toLocaleString('en-IN')} exceeds remaining balance of ₹${previousBalance.toLocaleString('en-IN')}.`
          );
        }

        const safeCollected = Math.min(collectedAmount, previousBalance);
        const derived = derivePaymentStatusAfterCollection({
          totalAmount,
          previousPaid,
          collectedAmount: safeCollected,
          existingTransactionCount: existingValidPayments.length,
        });

        const bookingNumber = getBookingOrderNumber(bookingData);
        const serviceTitle =
          bookingData.subType ||
          bookingData.requirements?.eventType ||
          (bookingData.jobType === 'printing_press' ? 'Printing Press Order' : 'Photography Booking');

        const paymentRecord: PaymentRecord = {
          id: paymentDocRef.id,
          studioId,
          receiptNumber,
          bookingId: bookingData.id,
          bookingNumber,
          serviceTitle,
          invoiceId: invoiceSnaps[0]?.exists() ? invoiceSnaps[0].id : undefined,
          customerId: bookingData.customerId,
          customerName: bookingData.customerName,
          customerPhone: bookingData.customerPhone || '',
          amount: safeCollected,
          previousBalance,
          remainingBalance: derived.newBalance,
          orderTotalAmount: totalAmount,
          paymentType: derived.paymentType,
          status: derived.recordStatus,
          paymentMethod: input.paymentMethod,
          transactionRef: cleanTxRef || undefined,
          paymentDate: cleanDate,
          notes: cleanNotes || undefined,
          collectedBy: collectedByName,
          collectedByUid: collectedByUid || undefined,
          idempotencyKey: cleanIdempotencyKey || undefined,
          updatedBy: collectedByName,
          createdAt: now,
        };

        const existingHistory = Array.isArray(bookingData.history) ? [...bookingData.history] : [];
        existingHistory.push({
          id: `pay-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          fromStatus: bookingData.paymentStatus || (previousPaid > 0 ? 'partially_paid' : 'unpaid'),
          toStatus: derived.bookingPaymentStatus,
          timestamp: now,
          updatedBy: collectedByName,
          notes: `Collected ₹${safeCollected.toLocaleString('en-IN')} via ${input.paymentMethod.toUpperCase()} (${receiptNumber})${cleanTxRef ? ` · Ref: ${cleanTxRef}` : ''}`,
        });

        tx.set(paymentDocRef, cleanUndefined(paymentRecord));
        tx.update(
          bookingRef,
          cleanUndefined({
            studioId,
            bookingNumber,
            advancePaid: derived.newPaid,
            balanceDue: derived.newBalance,
            paymentStatus: derived.bookingPaymentStatus,
            updatedAt: now,
            updatedBy: collectedByName,
            history: existingHistory,
          })
        );

        // Sync linked non-cancelled invoices so Invoices / Dashboard stay aligned
        invoiceSnaps.forEach((invSnap) => {
          if (!invSnap.exists()) return;
          const invData = invSnap.data() as Invoice;
          const invGrand = Math.max(0, roundCurrency(invData.grandTotal));
          const updatedInvPaid = Math.min(
            invGrand,
            roundCurrency(Math.max(Number(invData.paidAmount) || 0, previousPaid) + safeCollected)
          );
          const invStatus: PaymentStatus =
            invGrand > 0 && updatedInvPaid >= invGrand
              ? 'paid'
              : updatedInvPaid > 0
              ? 'partially_paid'
              : 'unpaid';

          tx.update(
            invSnap.ref,
            cleanUndefined({
              paidAmount: updatedInvPaid,
              paymentStatus: invStatus,
              status: invStatus,
              paymentMethod: input.paymentMethod,
              updatedAt: now,
              updatedBy: collectedByName,
            })
          );
        });

        return paymentRecord;
      });

      return createdRecord;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `studios/${studioId}/payments`);
      throw error;
    }
  },
};

/**
 * One-Click Conversion: Converts an approved Quotation into:
 * 1. Customer record (creates if not existing)
 * 2. Booking record
 * 3. Work Order record
 * 4. Calendar Item record (Event Schedule)
 * 5. Payment Record (if initial advance payment provided)
 * 6. Invoice record
 * 7. Updates Quotation status to 'converted_to_booking'
 * 8. Updates linked Inquiry status to 'confirmed'
 */
export async function convertQuotationToBooking(
  quotation: Quotation,
  advanceAmount: number = 0,
  paymentMethod: 'cash' | 'upi' | 'card' | 'bank_transfer' = 'upi'
): Promise<{ bookingId: string; invoiceId: string; customerId: string }> {
  const studioId = getStudioIdOrThrow();
  const batch = writeBatch(db);
  const now = new Date().toISOString();

  // 1. Ensure or find Customer ID
  let customerId = quotation.customerId;
  if (!customerId) {
    const customerDocRef = doc(collection(db, 'studios', studioId, 'customers'));
    customerId = customerDocRef.id;
    const newCust: Customer = {
      id: customerId,
      name: quotation.customerName,
      phone: quotation.customerPhone,
      email: quotation.customerEmail || '',
      address: quotation.customerAddress || '',
      createdAt: now,
    };
    batch.set(customerDocRef, cleanUndefined(newCust));
  }

  // 2. Create Booking Document
  const bookingDocRef = doc(collection(db, 'studios', studioId, 'bookings'));
  const bookingId = bookingDocRef.id;

  const totalAmount = quotation.grandTotal;
  const balanceDue = Math.max(0, totalAmount - advanceAmount);

  const bookingData: Booking = {
    id: bookingId,
    customerId,
    customerName: quotation.customerName,
    customerPhone: quotation.customerPhone,
    jobType: 'studio_shoot',
    subType: quotation.eventType || 'Photography Event',
    description: `Converted from Quotation ${quotation.quotationNumber}. Services: ${quotation.items.map(i => i.serviceName).join(', ')}`,
    bookingDate: quotation.eventDate || now.split('T')[0],
    deliveryDate: quotation.eventDate || now.split('T')[0],
    status: 'pending',
    totalAmount,
    advancePaid: advanceAmount,
    balanceDue,
    notes: `Quotation Ref: ${quotation.quotationNumber}. ${quotation.termsAndConditions ? 'Terms: ' + quotation.termsAndConditions : ''}`,
    requirements: {
      eventType: quotation.eventType || 'Photography Event',
      eventDate: quotation.eventDate || now.split('T')[0],
      eventTime: '09:00 AM',
      venue: quotation.eventVenue || '',
      numberOfDays: 1,
      numberOfCameras: 2,
      droneRequired: quotation.items.some(i => i.serviceName.toLowerCase().includes('drone')),
      ledWallRequired: quotation.items.some(i => i.serviceName.toLowerCase().includes('led')),
      craneRequired: quotation.items.some(i => i.serviceName.toLowerCase().includes('crane')),
      liveStreamingRequired: quotation.items.some(i => i.serviceName.toLowerCase().includes('stream')),
      photoEditingRequired: true,
      albumDesignRequired: quotation.items.some(i => i.serviceName.toLowerCase().includes('album')),
      albumPrintingRequired: quotation.items.some(i => i.serviceName.toLowerCase().includes('printing') || i.serviceName.toLowerCase().includes('album')),
      videoEditingRequired: quotation.items.some(i => i.serviceName.toLowerCase().includes('video')),
      highlightReelRequired: quotation.items.some(i => i.serviceName.toLowerCase().includes('film') || i.serviceName.toLowerCase().includes('highlight')),
      requiredDeliveryDate: quotation.eventDate || now.split('T')[0],
    },
    progress: {
      eventProgress: 'not_started',
      editingProgress: 'not_started',
      printingProgress: 'not_started',
      deliveryStatus: 'pending',
      updatedAt: now,
    },
    createdAt: now,
    updatedAt: now,
  };
  batch.set(bookingDocRef, cleanUndefined(bookingData));

  // 3. Create Work Order Document
  const orderDocRef = doc(collection(db, 'studios', studioId, 'orders'));
  const orderData: WorkOrder = {
    id: orderDocRef.id,
    orderNumber: `WO-${Math.floor(1000 + Math.random() * 9000)}`,
    bookingId,
    quotationId: quotation.id,
    customerId,
    customerName: quotation.customerName,
    customerPhone: quotation.customerPhone,
    eventType: quotation.eventType,
    eventDate: quotation.eventDate,
    venue: quotation.eventVenue || '',
    items: quotation.items,
    progress: {
      eventProgress: 'not_started',
      editingProgress: 'not_started',
      printingProgress: 'not_started',
      deliveryStatus: 'pending',
      updatedAt: now,
    },
    status: 'scheduled',
    createdAt: now,
    updatedAt: now,
  };
  batch.set(orderDocRef, cleanUndefined(orderData));

  // 4. Create Calendar Item (Event Schedule)
  const calDocRef = doc(collection(db, 'studios', studioId, 'calendar'));
  const calItem: CalendarItem = {
    id: calDocRef.id,
    title: `${quotation.customerName} - ${quotation.eventType}`,
    date: quotation.eventDate || now.split('T')[0],
    time: '09:00 AM',
    type: 'team_booking',
    status: 'busy',
    entityId: bookingId,
    entityType: 'booking',
    details: `Venue: ${quotation.eventVenue || 'TBD'}. Services: ${quotation.items.map(i => i.serviceName).join(', ')}`,
    createdAt: now,
  };
  batch.set(calDocRef, cleanUndefined(calItem));

  // 5. Create Invoice Document
  const invoiceDocRef = doc(collection(db, 'studios', studioId, 'invoices'));
  const invoiceId = invoiceDocRef.id;
  const invoiceNum = `INV-${Math.floor(1000 + Math.random() * 9000)}`;

  const paymentStatus = advanceAmount >= totalAmount ? 'paid' : (advanceAmount > 0 ? 'partially_paid' : 'unpaid');

  const invoiceData: Invoice = {
    id: invoiceId,
    bookingId,
    customerId,
    customerName: quotation.customerName,
    invoiceNumber: invoiceNum,
    items: quotation.items.map((item) => ({
      id: item.id,
      description: `${item.serviceName}${item.description ? ' - ' + item.description : ''}`,
      rate: item.unitPrice,
      qty: item.quantity,
      total: item.total,
    })),
    subtotal: quotation.subTotal,
    discount: quotation.totalDiscount,
    tax: quotation.totalGst,
    grandTotal: quotation.grandTotal,
    paidAmount: advanceAmount,
    paymentStatus,
    paymentMethod,
    invoiceDate: now.split('T')[0],
    createdAt: now,
  };
  batch.set(invoiceDocRef, cleanUndefined(invoiceData));

  // 6. Create Payment Record if advance paid
  if (advanceAmount > 0) {
    const paymentDocRef = doc(collection(db, 'studios', studioId, 'payments'));
    const payDate = now.split('T')[0];
    const remainingAfterAdv = Math.max(0, roundCurrency(totalAmount - advanceAmount));
    const paymentData: PaymentRecord = {
      id: paymentDocRef.id,
      studioId,
      receiptNumber: generateReceiptNumber(payDate),
      bookingId,
      bookingNumber: getBookingOrderNumber({ id: bookingId }),
      serviceTitle: quotation.eventType || 'Booking',
      invoiceId,
      customerId,
      customerName: quotation.customerName,
      customerPhone: quotation.customerPhone || '',
      amount: advanceAmount,
      previousBalance: totalAmount,
      remainingBalance: remainingAfterAdv,
      orderTotalAmount: totalAmount,
      paymentType: advanceAmount >= totalAmount ? 'full' : 'advance',
      status: advanceAmount >= totalAmount ? 'fully_paid' : 'advance_received',
      paymentMethod,
      paymentDate: payDate,
      notes: `Advance payment upon booking quotation ${quotation.quotationNumber}`,
      collectedBy: auth.currentUser?.displayName || auth.currentUser?.email || 'Studio Admin',
      collectedByUid: auth.currentUser?.uid || undefined,
      createdAt: now,
    };
    batch.set(paymentDocRef, cleanUndefined(paymentData));
  }

  // 7. Update Quotation Status + Append Status History
  const quoDocRef = doc(db, 'studios', studioId, 'quotations', quotation.id);
  const updatedHistory: StatusHistoryItem[] = [
    ...(quotation.history || []),
    {
      id: `hist-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      fromStatus: quotation.status,
      toStatus: 'converted_to_booking',
      timestamp: now,
      updatedBy: 'Studio Admin',
      notes: `Converted to Booking #${bookingId.slice(0, 6).toUpperCase()} & Invoice #${invoiceNum}`,
    },
  ];
  batch.update(quoDocRef, cleanUndefined({
    status: 'converted_to_booking',
    convertedBookingId: bookingId,
    history: updatedHistory,
    updatedAt: now,
  }));

  // 8. Update Inquiry Status if linked
  if (quotation.inquiryId) {
    const inqDocRef = doc(db, 'studios', studioId, 'inquiries', quotation.inquiryId);
    batch.update(inqDocRef, {
      status: 'confirmed',
      updatedAt: now,
    });
  }

  await batch.commit();

  return { bookingId, invoiceId, customerId };
}

// ==========================================
// 6. ADMIN & SUPER ADMIN SERVICE
// ==========================================

const GENERIC_STUDIO_NAMES = new Set([
  'studio',
  'no name studio',
  'unnamed studio',
  'my studio',
  'your studio',
]);

function pickMeaningfulName(candidates: Array<unknown>, allowGeneric = false): string {
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const trimmed = candidate.trim();
    if (!trimmed) continue;
    if (!allowGeneric && GENERIC_STUDIO_NAMES.has(trimmed.toLowerCase())) continue;
    return trimmed;
  }
  return '';
}

export function resolveStudioDisplayName(record: any): string {
  if (!record) return '';
  const candidates = [
    record.studioName,
    record.businessName,
    record.name,
    record.profile?.studioName,
    record.profile?.businessName,
    record.profile?.name,
    record.settings?.studioName,
    record.settings?.businessName,
  ];
  return pickMeaningfulName(candidates, false) || pickMeaningfulName(candidates, true);
}

async function enrichStudioRecord(studioId: string, rawData: any): Promise<any> {
  const data = rawData || {};
  let subProfile: any = null;
  let subSettings: any = null;

  const rootMeaningfulName = pickMeaningfulName(
    [data.studioName, data.businessName, data.name],
    false
  );
  const missingContact = !data.ownerName || !(data.mobileNumber || data.phone) || !data.email;

  // Read-only enrichment for existing studios whose root document lacks a real name or contact fields
  if (!rootMeaningfulName || missingContact) {
    try {
      const [profileSnap, settingsSnap] = await Promise.all([
        getDoc(doc(db, 'studios', studioId, 'profile', 'profile')).catch(() => null),
        getDoc(doc(db, 'studios', studioId, 'settings', 'settings')).catch(() => null),
      ]);
      if (profileSnap && profileSnap.exists()) {
        subProfile = profileSnap.data();
      }
      if (settingsSnap && settingsSnap.exists()) {
        const sDoc = settingsSnap.data() || {};
        subSettings = sDoc.settings || null;
        if (!subProfile && sDoc.profile) {
          subProfile = sDoc.profile;
        } else if (subProfile && sDoc.profile) {
          subProfile = { ...sDoc.profile, ...subProfile };
        }
      }
    } catch {
      // Ignore subcollection read errors and fall back to root studio doc fields
    }
  }

  const resolvedName =
    pickMeaningfulName(
      [
        data.studioName,
        data.businessName,
        data.name,
        subProfile?.studioName,
        subProfile?.businessName,
        subProfile?.name,
        subSettings?.studioName,
        subSettings?.businessName,
      ],
      false
    ) ||
    pickMeaningfulName(
      [
        data.studioName,
        data.businessName,
        data.name,
        subProfile?.studioName,
        subProfile?.businessName,
        subProfile?.name,
      ],
      true
    );

  const resolvedOwner =
    (typeof data.ownerName === 'string' && data.ownerName.trim()) ||
    (typeof subProfile?.ownerName === 'string' && subProfile.ownerName.trim()) ||
    '';
  const resolvedEmail =
    (typeof data.email === 'string' && data.email.trim()) ||
    (typeof subProfile?.email === 'string' && subProfile.email.trim()) ||
    '';
  const resolvedMobile =
    (typeof data.mobileNumber === 'string' && data.mobileNumber.trim()) ||
    (typeof data.phone === 'string' && data.phone.trim()) ||
    (typeof subProfile?.mobileNumber === 'string' && subProfile.mobileNumber.trim()) ||
    (typeof subProfile?.phone === 'string' && subProfile.phone.trim()) ||
    '';

  return {
    ...data,
    id: studioId,
    studioId: (typeof data.studioId === 'string' && data.studioId.trim()) || studioId,
    studioName: resolvedName || data.studioName || '',
    businessName: resolvedName || data.businessName || '',
    ownerName: resolvedOwner || data.ownerName || '',
    email: resolvedEmail || data.email || '',
    mobileNumber: resolvedMobile || data.mobileNumber || '',
    createdAt: data.createdAt || subProfile?.createdAt || '',
  };
}

export const dbAdmin = {
  getAllStudios: async (): Promise<any[]> => {
    try {
      const colRef = collection(db, 'studios');
      const snap = await getDocs(colRef);
      const enriched = await Promise.all(
        snap.docs.map((d) => enrichStudioRecord(d.id, d.data()))
      );
      return enriched.sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      );
    } catch (error) {
      console.error("Admin Error fetching studios:", error);
      throw error;
    }
  },

  subscribeToStudios: (
    onUpdate: (studios: any[]) => void,
    onError?: (error: any) => void
  ): (() => void) => {
    const colRef = collection(db, 'studios');
    let latestSeq = 0;
    return onSnapshot(
      colRef,
      async (snap) => {
        const seq = ++latestSeq;
        try {
          const enriched = await Promise.all(
            snap.docs.map((d) => enrichStudioRecord(d.id, d.data()))
          );
          if (seq !== latestSeq) return;
          enriched.sort((a, b) =>
            String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
          );
          onUpdate(enriched);
        } catch (err) {
          console.error("Admin Error enriching studios snapshot:", err);
          if (onError) onError(err);
        }
      },
      (err) => {
        console.error("Admin Error subscribing to studios:", err);
        if (onError) onError(err);
      }
    );
  },

  getAllUsers: async (): Promise<any[]> => {
    try {
      const colRef = collection(db, 'users');
      const snap = await getDocs(colRef);
      const list: any[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() });
      });
      return list;
    } catch (error) {
      console.error("Admin Error fetching users:", error);
      throw error;
    }
  },

  updateStudioStatus: async (studioId: string, status: 'active' | 'suspended'): Promise<void> => {
    try {
      const docRef = doc(db, 'studios', studioId);
      await updateDoc(docRef, {
        status,
        updatedAt: new Date().toISOString()
      });
      await dbAdmin.logAction('STUDIO_STATUS_CHANGED', `Studio ${studioId} status set to ${status}`);
    } catch (error) {
      console.error("Admin Error updating studio status:", error);
      throw error;
    }
  },

  updateStudioPlan: async (studioId: string, plan: string, isPremium: boolean): Promise<void> => {
    try {
      const docRef = doc(db, 'studios', studioId);
      await updateDoc(docRef, {
        plan,
        isPremium,
        updatedAt: new Date().toISOString()
      });
      await dbAdmin.logAction('STUDIO_PLAN_CHANGED', `Studio ${studioId} plan updated to ${plan} (Premium: ${isPremium})`);
    } catch (error) {
      console.error("Admin Error updating studio plan:", error);
      throw error;
    }
  },

  deleteStudio: async (studioId: string): Promise<void> => {
    try {
      // Delete main studio document
      await deleteDoc(doc(db, 'studios', studioId));
      await dbAdmin.logAction('STUDIO_DELETED', `Studio ${studioId} has been deleted completely`);
    } catch (error) {
      console.error("Admin Error deleting studio:", error);
      throw error;
    }
  },

  deleteUser: async (uid: string): Promise<void> => {
    try {
      await deleteDoc(doc(db, 'users', uid));
      await dbAdmin.logAction('USER_DELETED', `User ${uid} profile deleted from users collection`);
    } catch (error) {
      console.error("Admin Error deleting user:", error);
      throw error;
    }
  },

  logAction: async (actionType: string, message: string): Promise<void> => {
    try {
      const logRef = collection(db, 'admin_logs');
      await addDoc(logRef, {
        actionType,
        message,
        timestamp: new Date().toISOString(),
        adminEmail: 'admin@lensmaster.com' // default or current
      });
    } catch (e) {
      console.error("Error writing admin log:", e);
    }
  },

  getAdminLogs: async (): Promise<any[]> => {
    try {
      const colRef = collection(db, 'admin_logs');
      const q = query(colRef, orderBy('timestamp', 'desc'));
      const snap = await getDocs(q);
      const list: any[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() });
      });
      return list;
    } catch (error) {
      // Fallback if index is not ready yet or collection missing
      console.warn("Could not retrieve logs, falling back to local list:", error);
      return [];
    }
  },

  createStudioManually: async (
    studioId: string,
    businessName: string,
    ownerName: string,
    email: string,
    mobileNumber: string,
    address: string,
    plan: string = 'Free Trial',
    status: 'active' | 'suspended' = 'active'
  ): Promise<void> => {
    try {
      const cleanStudioName = (businessName || '').trim();
      if (!cleanStudioName) {
        throw new Error('Studio Name is required.');
      }
      const cleanOwnerName = (ownerName || '').trim();
      const now = new Date().toISOString();
      const batch = writeBatch(db);

      const studioRef = doc(db, 'studios', studioId);
      batch.set(studioRef, {
        studioId,
        studioName: cleanStudioName,
        businessName: cleanStudioName,
        ownerName: cleanOwnerName,
        email,
        mobileNumber,
        phone: mobileNumber,
        address,
        status,
        plan,
        isPremium: plan.toLowerCase().includes('premium') || plan.toLowerCase().includes('enterprise'),
        createdAt: now,
        updatedAt: now,
        invoiceCounter: 100
      });

      const settingsRef = doc(db, 'studios', studioId, 'settings', 'settings');
      batch.set(settingsRef, {
        profile: {
          studioName: cleanStudioName,
          businessName: cleanStudioName,
          ownerName: cleanOwnerName,
          mobileNumber,
          email,
          address,
          gstNumber: ''
        },
        settings: {
          taxRate: 18,
          currency: 'INR',
          invoicePrefix: 'INV-',
          invoiceFooter: `Thank you for choosing ${cleanStudioName}!`,
          terms: '1. All disputes are subject to local jurisdiction.\n2. Goods once sold/printed cannot be returned or cancelled.\n3. Please pay dues before delivery.',
          authorizedSignatory: cleanOwnerName,
          printPreferences: {
            showLogo: true,
            showSignature: true,
            paperSize: 'A4'
          }
        },
        createdAt: now,
        updatedAt: now
      });

      // Initialize subcollections
      batch.set(doc(db, 'studios', studioId, 'customers', '_init'), { initialized: true });
      batch.set(doc(db, 'studios', studioId, 'bookings', '_init'), { initialized: true });
      batch.set(doc(db, 'studios', studioId, 'expenses', '_init'), { initialized: true });
      batch.set(doc(db, 'studios', studioId, 'inventory', '_init'), { initialized: true });
      batch.set(doc(db, 'studios', studioId, 'employees', '_init'), { initialized: true });
      batch.set(doc(db, 'studios', studioId, 'teams', '_init'), { initialized: true });
      batch.set(doc(db, 'studios', studioId, 'assignments', '_init'), { initialized: true });
      batch.set(doc(db, 'studios', studioId, 'calendar', '_init'), { initialized: true });

      await batch.commit();
      await dbAdmin.logAction('STUDIO_MANUALLY_CREATED', `Studio '${cleanStudioName}' manually created with ID: ${studioId}`);
    } catch (error) {
      console.error("Admin Error creating studio manually:", error);
      throw error;
    }
  },

  updateStudioDetails: async (studioId: string, fields: any): Promise<void> => {
    try {
      const normalizedFields: any = { ...fields };
      const incomingName =
        typeof fields.studioName === 'string' && fields.studioName.trim()
          ? fields.studioName.trim()
          : typeof fields.businessName === 'string' && fields.businessName.trim()
          ? fields.businessName.trim()
          : '';
      if (incomingName) {
        normalizedFields.studioName = incomingName;
        normalizedFields.businessName = incomingName;
      }
      if (normalizedFields.mobileNumber !== undefined) {
        normalizedFields.phone = normalizedFields.mobileNumber;
      }

      const now = new Date().toISOString();
      const docRef = doc(db, 'studios', studioId);
      await setDoc(
        docRef,
        cleanUndefined({
          ...normalizedFields,
          studioId,
          updatedAt: now,
        }),
        { merge: true }
      );

      // Sync settings doc if present (non-fatal)
      try {
        const setDocRef = doc(db, 'studios', studioId, 'settings', 'settings');
        const setDocSnap = await getDoc(setDocRef).catch(() => null);
        if (setDocSnap && setDocSnap.exists()) {
          const profileUpdate: any = {};
          const settingsUpdate: any = {};
          if (incomingName) {
            profileUpdate.businessName = incomingName;
            profileUpdate.studioName = incomingName;
            settingsUpdate.businessName = incomingName;
            settingsUpdate.studioName = incomingName;
          }
          if (normalizedFields.ownerName !== undefined) profileUpdate.ownerName = normalizedFields.ownerName;
          if (normalizedFields.email !== undefined) profileUpdate.email = normalizedFields.email;
          if (normalizedFields.mobileNumber !== undefined) {
            profileUpdate.mobileNumber = normalizedFields.mobileNumber;
            profileUpdate.phone = normalizedFields.mobileNumber;
          }
          if (normalizedFields.address !== undefined) profileUpdate.address = normalizedFields.address;

          const payload: any = { updatedAt: now };
          if (Object.keys(profileUpdate).length > 0) payload.profile = profileUpdate;
          if (Object.keys(settingsUpdate).length > 0) payload.settings = settingsUpdate;

          if (payload.profile || payload.settings) {
            await setDoc(setDocRef, cleanUndefined(payload), { merge: true });
          }
        }
      } catch (syncErr) {
        console.warn("Non-fatal settings sync warning:", syncErr);
      }

      // Sync profile/profile subdoc if it exists (non-fatal)
      try {
        const profileDocRef = doc(db, 'studios', studioId, 'profile', 'profile');
        const profileSnap = await getDoc(profileDocRef).catch(() => null);
        if (profileSnap && profileSnap.exists()) {
          const profilePatch: any = { updatedAt: now };
          if (incomingName) {
            profilePatch.studioName = incomingName;
            profilePatch.businessName = incomingName;
          }
          if (normalizedFields.ownerName !== undefined) profilePatch.ownerName = normalizedFields.ownerName;
          if (normalizedFields.email !== undefined) profilePatch.email = normalizedFields.email;
          if (normalizedFields.mobileNumber !== undefined) {
            profilePatch.mobileNumber = normalizedFields.mobileNumber;
            profilePatch.phone = normalizedFields.mobileNumber;
          }
          if (normalizedFields.address !== undefined) profilePatch.address = normalizedFields.address;
          await setDoc(profileDocRef, cleanUndefined(profilePatch), { merge: true });
        }
      } catch (profErr) {
        console.warn("Non-fatal profile sync warning:", profErr);
      }

      await dbAdmin.logAction('STUDIO_UPDATED', `Studio ${studioId} details updated.`).catch(() => {});
    } catch (error) {
      console.error("Admin Error updating studio details:", error);
      throw error;
    }
  },

  createUserManually: async (
    uid: string,
    email: string,
    ownerName: string,
    role: string = 'owner',
    studioId: string
  ): Promise<void> => {
    try {
      const now = new Date().toISOString();
      const batch = writeBatch(db);

      // Create main users/{uid} document
      const userRef = doc(db, 'users', uid);
      batch.set(userRef, {
        uid,
        email: email.trim().toLowerCase(),
        ownerName,
        role,
        studioId,
        createdAt: now,
        updatedAt: now
      });

      // If associated with a studio and is owner/staff, add to studio subcollection
      if (studioId && studioId !== 'admin') {
        const studioUserRef = doc(db, 'studios', studioId, 'users', uid);
        batch.set(studioUserRef, {
          uid,
          email: email.trim().toLowerCase(),
          role,
          ownerName,
          createdAt: now,
          updatedAt: now
        });
      }

      await batch.commit();
      await dbAdmin.logAction('USER_MANUALLY_CREATED', `User profile '${ownerName}' manually created for UID ${uid}`);
    } catch (error) {
      console.error("Admin Error creating user manually:", error);
      throw error;
    }
  },

  updateUserDetails: async (uid: string, fields: any): Promise<void> => {
    try {
      const userRef = doc(db, 'users', uid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        throw new Error(`User with UID ${uid} does not exist in Firestore.`);
      }
      const existingData = userSnap.data();
      const updatedFields = {
        ...fields,
        updatedAt: new Date().toISOString()
      };
      await updateDoc(userRef, updatedFields);

      // Also sync user in studio subcollection
      const sId = fields.studioId || existingData.studioId;
      if (sId && sId !== 'admin') {
        const studioUserRef = doc(db, 'studios', sId, 'users', uid);
        await setDoc(studioUserRef, {
          uid,
          email: fields.email || existingData.email,
          role: fields.role || existingData.role || 'owner',
          ownerName: fields.ownerName || existingData.ownerName || 'Owner',
          updatedAt: new Date().toISOString()
        }, { merge: true });
      }

      await dbAdmin.logAction('USER_UPDATED', `User document ${uid} updated.`);
    } catch (error) {
      console.error("Admin Error updating user details:", error);
      throw error;
    }
  },

  repairMissingSubcollections: async (studioId: string): Promise<void> => {
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'studios', studioId, 'customers', '_init'), { initialized: true });
      batch.set(doc(db, 'studios', studioId, 'bookings', '_init'), { initialized: true });
      batch.set(doc(db, 'studios', studioId, 'expenses', '_init'), { initialized: true });
      batch.set(doc(db, 'studios', studioId, 'inventory', '_init'), { initialized: true });
      batch.set(doc(db, 'studios', studioId, 'employees', '_init'), { initialized: true });
      batch.set(doc(db, 'studios', studioId, 'teams', '_init'), { initialized: true });
      batch.set(doc(db, 'studios', studioId, 'assignments', '_init'), { initialized: true });
      batch.set(doc(db, 'studios', studioId, 'calendar', '_init'), { initialized: true });
      await batch.commit();
      await dbAdmin.logAction('SUBCOLLECTIONS_REPAIRED', `Missing subcollections repaired for studio ${studioId}`);
    } catch (error) {
      console.error("Admin Error repairing subcollections:", error);
      throw error;
    }
  },

  syncUserAndStudioRecords: async (): Promise<{ syncedCount: number }> => {
    try {
      const usersCol = collection(db, 'users');
      const studiosCol = collection(db, 'studios');
      const usersSnap = await getDocs(usersCol);
      const studiosSnap = await getDocs(studiosCol);

      const studiosMap = new Map();
      studiosSnap.forEach(d => studiosMap.set(d.id, d.data()));

      let syncedCount = 0;
      for (const userDoc of usersSnap.docs) {
        const uData = userDoc.data();
        const sId = uData.studioId;
        if (sId && sId !== 'admin' && studiosMap.has(sId)) {
          // Verify subcollection doc users/{uid} inside studios/{studioId}
          const studioUserRef = doc(db, 'studios', sId, 'users', userDoc.id);
          await setDoc(studioUserRef, {
            uid: userDoc.id,
            email: uData.email,
            role: uData.role || 'owner',
            ownerName: uData.ownerName || 'Owner',
            createdAt: uData.createdAt || new Date().toISOString()
          }, { merge: true });
          syncedCount++;
        }
      }

      await dbAdmin.logAction('RECORDS_SYNCED', `Synced ${syncedCount} user/studio relational subcollection documents.`);
      return { syncedCount };
    } catch (error) {
      console.error("Admin Error syncing records:", error);
      throw error;
    }
  },

  deleteOrphanDocuments: async (): Promise<{ deletedUsers: number, deletedStudios: number }> => {
    try {
      const usersCol = collection(db, 'users');
      const studiosCol = collection(db, 'studios');
      const usersSnap = await getDocs(usersCol);
      const studiosSnap = await getDocs(studiosCol);

      const studioIds = new Set(studiosSnap.docs.map(d => d.id));
      let deletedUsers = 0;
      let deletedStudios = 0;

      // Find users whose studioId is deleted and delete or un-link them
      for (const userDoc of usersSnap.docs) {
        const uData = userDoc.data();
        const sId = uData.studioId;
        if (sId && sId !== 'admin' && !studioIds.has(sId)) {
          // Delete user doc or set studioId to null
          await deleteDoc(doc(db, 'users', userDoc.id));
          deletedUsers++;
        }
      }

      await dbAdmin.logAction('ORPHANS_CLEANED', `Safely cleaned up orphans: deleted ${deletedUsers} orphaned user records.`);
      return { deletedUsers, deletedStudios };
    } catch (error) {
      console.error("Admin Error deleting orphan documents:", error);
      throw error;
    }
  },

  createDemoStudio: async (businessName: string, ownerName: string, email: string): Promise<string> => {
    const demoStudioId = 'demo_' + doc(collection(db, 'studios')).id;
    const now = new Date().toISOString();
    const batch = writeBatch(db);

    // Create Studio document
    const studioRef = doc(db, 'studios', demoStudioId);
    batch.set(studioRef, {
      businessName,
      ownerName,
      email,
      mobileNumber: '+91 9999988888',
      phone: '+91 9999988888',
      address: '123, Creative Street, Photo City',
      gstNumber: '09DEMO1234A1Z0',
      invoiceCounter: 105,
      status: 'active',
      plan: 'Premium Annual',
      isPremium: true,
      createdAt: now,
      updatedAt: now
    });

    // Create Settings
    const settingsRef = doc(db, 'studios', demoStudioId, 'settings', 'settings');
    const defaultSettings = {
      profile: {
        studioName: businessName,
        ownerName,
        mobileNumber: '+91 9999988888',
        email,
        address: '123, Creative Street, Photo City',
        gstNumber: '09DEMO1234A1Z0',
        studioLogo: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&q=80&w=200'
      },
      settings: {
        taxRate: 18,
        currency: 'INR',
        invoicePrefix: 'DEMO-',
        terms: '1. Subject to local jurisdiction.\n2. Standard warranty applies.\n3. Complete payments before dispatch.',
        authorizedSignatory: ownerName,
        printPreferences: {
          showLogo: true,
          showSignature: true,
          paperSize: 'A4'
        }
      }
    };
    batch.set(settingsRef, {
      ...defaultSettings,
      createdAt: now,
      updatedAt: now
    });

    // Subcollections initialization docs
    batch.set(doc(db, 'studios', demoStudioId, 'customers', '_init'), { initialized: true });
    batch.set(doc(db, 'studios', demoStudioId, 'bookings', '_init'), { initialized: true });
    batch.set(doc(db, 'studios', demoStudioId, 'expenses', '_init'), { initialized: true });
    batch.set(doc(db, 'studios', demoStudioId, 'inventory', '_init'), { initialized: true });

    // Add some realistic demo customers
    const cust1Id = doc(collection(db, 'studios', demoStudioId, 'customers')).id;
    batch.set(doc(db, 'studios', demoStudioId, 'customers', cust1Id), {
      id: cust1Id,
      name: 'Rohan Sharma',
      phone: '9876543210',
      email: 'rohan@example.com',
      address: 'Khaga, Fatehpur, UP',
      createdAt: now
    });

    const cust2Id = doc(collection(db, 'studios', demoStudioId, 'customers')).id;
    batch.set(doc(db, 'studios', demoStudioId, 'customers', cust2Id), {
      id: cust2Id,
      name: 'Priya Patel',
      phone: '9123456789',
      email: 'priya@example.com',
      address: 'Civil Lines, Prayagraj',
      createdAt: now
    });

    // Add a demo booking
    const bookingId = doc(collection(db, 'studios', demoStudioId, 'bookings')).id;
    batch.set(doc(db, 'studios', demoStudioId, 'bookings', bookingId), {
      id: bookingId,
      customerId: cust1Id,
      customerName: 'Rohan Sharma',
      customerPhone: '9876543210',
      jobType: 'studio_shoot',
      subType: 'Wedding Portrait Session',
      description: 'Outdoor pre-wedding photoshoot at historical gardens.',
      bookingDate: now.split('T')[0],
      deliveryDate: now.split('T')[0],
      status: 'completed',
      totalAmount: 15000,
      advancePaid: 5000,
      balanceDue: 10000,
      createdAt: now,
      updatedAt: now
    });

    // Add some inventory
    const invId = doc(collection(db, 'studios', demoStudioId, 'inventory')).id;
    batch.set(doc(db, 'studios', demoStudioId, 'inventory', invId), {
      id: invId,
      itemName: 'Glossy Photo Paper A4',
      quantity: 120,
      minThreshold: 30,
      unit: 'sheets',
      updatedAt: now
    });

    await batch.commit();
    await dbAdmin.logAction('DEMO_STUDIO_CREATED', `Demo studio '${businessName}' generated with ID ${demoStudioId}`);
    return demoStudioId;
  }
};

// ==========================================
// 15. STUDIO SERVICE CATEGORIES SERVICE
// ==========================================
export const dbServiceCategories = {
  subscribe: (callback: (categories: ServiceCategory[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'serviceCategories');
    const q = query(colRef, orderBy('displayOrder', 'asc'));

    return onSnapshot(
      q,
      async (snapshot) => {
        const categories: ServiceCategory[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          categories.push({ id: doc.id, ...doc.data() } as ServiceCategory);
        });

        // Seed default categories if empty
        if (categories.length === 0) {
          try {
            await dbServiceCategories.seedDefaults(studioId);
          } catch (e) {
            console.warn("Could not seed default categories:", e);
          }
        }

        callback(categories);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/serviceCategories`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  seedDefaults: async (studioId: string) => {
    const defaultCategories: Omit<ServiceCategory, 'id' | 'createdAt'>[] = [
      { name: 'Video', status: 'Active', description: 'Drone, cinematography, traditional video & highlights', displayOrder: 1 },
      { name: 'Photograph', status: 'Active', description: 'Portrait, passport, studio photoshoot & albums', displayOrder: 2 },
      { name: 'Printing Press', status: 'Active', description: 'Flex, banners, mugs, photo frames & cards', displayOrder: 3 },
      { name: 'Album Design', status: 'Active', description: 'Canvera/Velvet custom photobooks & acrylic prints', displayOrder: 4 },
    ];

    const batch = writeBatch(db);
    const colRef = collection(db, 'studios', studioId, 'serviceCategories');
    defaultCategories.forEach((cat) => {
      const docRef = doc(colRef);
      batch.set(docRef, cleanUndefined({
        id: docRef.id,
        ...cat,
        createdAt: new Date().toISOString()
      }));
    });
    await batch.commit();
  },

  add: async (category: Omit<ServiceCategory, 'id' | 'createdAt'>): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'serviceCategories');
    const newDocRef = doc(colRef);
    const newCat: ServiceCategory = {
      ...category,
      id: newDocRef.id,
      createdAt: new Date().toISOString(),
    };
    await setDoc(newDocRef, cleanUndefined(newCat));
    return newDocRef.id;
  },

  update: async (id: string, updates: Partial<ServiceCategory>): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'serviceCategories', id);
    await updateDoc(docRef, cleanUndefined(updates));
  },

  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'serviceCategories', id);
    await deleteDoc(docRef);
  }
};

// ==========================================
// 16. STUDIO SERVICES SERVICE
// ==========================================
export const dbStudioServices = {
  subscribe: (callback: (services: StudioService[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'services');
    const q = query(colRef, orderBy('displayOrder', 'asc'));

    return onSnapshot(
      q,
      async (snapshot) => {
        const services: StudioService[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          services.push({ id: doc.id, ...doc.data() } as StudioService);
        });

        // Seed default studio services if empty
        if (services.length === 0) {
          try {
            await dbStudioServices.seedDefaults(studioId);
          } catch (e) {
            console.warn("Could not seed default studio services:", e);
          }
        }

        callback(services);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/services`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  seedDefaults: async (studioId: string) => {
    const now = new Date().toISOString();
    const defaultServices: Omit<StudioService, 'id' | 'createdAt' | 'updatedAt'>[] = [
      {
        serialNo: '000001',
        name: 'Drone Video',
        categoryId: 'cat_video',
        categoryName: 'Video',
        investCost: 4000,
        sellingCost: 5000,
        taxRate: 18,
        basePrice: 5000,
        displayOrder: 1,
        status: 'active',
      },
      {
        serialNo: '000002',
        name: 'Cinematography',
        categoryId: 'cat_video',
        categoryName: 'Video',
        investCost: 10000,
        sellingCost: 11000,
        taxRate: 18,
        basePrice: 11000,
        displayOrder: 2,
        status: 'active',
      },
      {
        serialNo: '000003',
        name: 'Short Video Highlight',
        categoryId: 'cat_video',
        categoryName: 'Video',
        investCost: 6000,
        sellingCost: 7000,
        taxRate: 18,
        basePrice: 7000,
        displayOrder: 3,
        status: 'active',
      },
      {
        serialNo: '000004',
        name: 'Traditional Video Full HD',
        categoryId: 'cat_video',
        categoryName: 'Video',
        investCost: 8000,
        sellingCost: 9000,
        taxRate: 18,
        basePrice: 9000,
        displayOrder: 4,
        status: 'active',
      },
      {
        serialNo: '000005',
        name: 'Passport size photo (10 qty)',
        categoryId: 'cat_photo',
        categoryName: 'Photograph',
        investCost: 50,
        sellingCost: 70,
        taxRate: 18,
        basePrice: 70,
        displayOrder: 5,
        status: 'active',
      },
      {
        serialNo: '000006',
        name: 'Passport size photo (50 qty)',
        categoryId: 'cat_photo',
        categoryName: 'Photograph',
        investCost: 70,
        sellingCost: 100,
        taxRate: 18,
        basePrice: 100,
        displayOrder: 6,
        status: 'active',
      },
      {
        serialNo: '000007',
        name: 'Photograph Album size (15 × 30)',
        categoryId: 'cat_photo',
        categoryName: 'Photograph',
        investCost: 450,
        sellingCost: 700,
        taxRate: 18,
        basePrice: 700,
        displayOrder: 7,
        status: 'active',
      },
      {
        serialNo: '000008',
        name: 'Photograph Album size (15 × 36)',
        categoryId: 'cat_photo',
        categoryName: 'Photograph',
        investCost: 5000,
        sellingCost: 6000,
        taxRate: 18,
        basePrice: 6000,
        displayOrder: 8,
        status: 'active',
      }
    ];

    const batch = writeBatch(db);
    const colRef = collection(db, 'studios', studioId, 'services');
    defaultServices.forEach((s) => {
      const docRef = doc(colRef);
      batch.set(docRef, cleanUndefined({
        ...s,
        id: docRef.id,
        createdAt: now,
        updatedAt: now
      }));
    });
    await batch.commit();
  },

  add: async (service: Omit<StudioService, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'services');
    const newDocRef = doc(colRef);
    const now = new Date().toISOString();
    const newService: StudioService = {
      ...service,
      id: newDocRef.id,
      createdAt: now,
      updatedAt: now
    };
    await setDoc(newDocRef, cleanUndefined(newService));
    return newDocRef.id;
  },

  update: async (id: string, updates: Partial<StudioService>): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'services', id);
    await updateDoc(docRef, cleanUndefined({
      ...updates,
      updatedAt: new Date().toISOString()
    }));
  },

  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'services', id);
    await deleteDoc(docRef);
  },

  duplicate: async (service: StudioService): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'services');
    const newDocRef = doc(colRef);
    const now = new Date().toISOString();
    const duplicated: StudioService = {
      ...service,
      id: newDocRef.id,
      name: `${service.name} (Copy)`,
      displayOrder: service.displayOrder + 1,
      createdAt: now,
      updatedAt: now
    };
    await setDoc(newDocRef, cleanUndefined(duplicated));
    return newDocRef.id;
  }
};

// ==========================================
// 17. STUDIO PACKAGES SERVICE
// ==========================================
export const dbStudioPackages = {
  subscribe: (callback: (packages: StudioPackage[]) => void, onError?: (err: Error) => void) => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'packages');
    const q = query(colRef, orderBy('createdAt', 'desc'));

    return onSnapshot(
      q,
      async (snapshot) => {
        const packages: StudioPackage[] = [];
        snapshot.forEach((doc) => {
          if (doc.id === '_init') return;
          packages.push({ id: doc.id, ...doc.data() } as StudioPackage);
        });

        // Seed default packages if empty
        if (packages.length === 0) {
          try {
            await dbStudioPackages.seedDefaults(studioId);
          } catch (e) {
            console.warn("Could not seed default packages:", e);
          }
        }

        callback(packages);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `studios/${studioId}/packages`);
        if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      }
    );
  },

  seedDefaults: async (studioId: string) => {
    const now = new Date().toISOString();
    const defaultPackages: Omit<StudioPackage, 'id' | 'createdAt' | 'updatedAt'>[] = [
      {
        packageName: 'Silver Wedding Package',
        packagePrice: 75000,
        discount: 5000,
        description: 'Ideal for 1-day wedding celebrations. Includes Traditional Photo + Full HD Film + Velvet Album.',
        includedServices: [
          { serviceId: 's1', serviceName: 'Wedding Photography', quantity: 1, unitPrice: 45000 },
          { serviceId: 's2', serviceName: 'Wedding Cinematic Film', quantity: 1, unitPrice: 35000 }
        ]
      },
      {
        packageName: 'Gold Grand Package',
        packagePrice: 135000,
        discount: 10000,
        description: 'Most popular package! Candid Photo + Cinematic Film + Pre-Wedding Shoot + 4K Drone + Velvet Album.',
        includedServices: [
          { serviceId: 's1', serviceName: 'Wedding Photography', quantity: 1, unitPrice: 45000 },
          { serviceId: 's2', serviceName: 'Wedding Cinematic Film', quantity: 1, unitPrice: 50000 },
          { serviceId: 's3', serviceName: 'Pre-Wedding Shoot', quantity: 1, unitPrice: 25000 },
          { serviceId: 's4', serviceName: '4K Aerial Drone Coverage', quantity: 1, unitPrice: 18000 }
        ]
      },
      {
        packageName: 'Royal Luxury Wedding Package',
        packagePrice: 225000,
        discount: 20000,
        description: 'Complete luxury solution: 2 Photographers + 2 Cinematographers + Drone + Live Streaming + 2 Acrylic Albums + Teaser Reel.',
        includedServices: [
          { serviceId: 's1', serviceName: 'Wedding Photography', quantity: 2, unitPrice: 45000 },
          { serviceId: 's2', serviceName: 'Wedding Cinematic Film', quantity: 2, unitPrice: 50000 },
          { serviceId: 's3', serviceName: '4K Aerial Drone Coverage', quantity: 1, unitPrice: 18000 },
          { serviceId: 's5', serviceName: 'Multi-Cam Live Streaming', quantity: 1, unitPrice: 20000 },
          { serviceId: 's6', serviceName: 'Silk Velvet Photobook Album', quantity: 2, unitPrice: 15000 }
        ]
      }
    ];

    const batch = writeBatch(db);
    const colRef = collection(db, 'studios', studioId, 'packages');
    defaultPackages.forEach((pkg) => {
      const docRef = doc(colRef);
      batch.set(docRef, cleanUndefined({
        ...pkg,
        id: docRef.id,
        createdAt: now,
        updatedAt: now
      }));
    });
    await batch.commit();
  },

  add: async (pkg: Omit<StudioPackage, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> => {
    const studioId = getStudioIdOrThrow();
    const colRef = collection(db, 'studios', studioId, 'packages');
    const newDocRef = doc(colRef);
    const now = new Date().toISOString();
    const newPkg: StudioPackage = {
      ...pkg,
      id: newDocRef.id,
      createdAt: now,
      updatedAt: now
    };
    await setDoc(newDocRef, cleanUndefined(newPkg));
    return newDocRef.id;
  },

  update: async (id: string, updates: Partial<StudioPackage>): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'packages', id);
    await updateDoc(docRef, cleanUndefined({
      ...updates,
      updatedAt: new Date().toISOString()
    }));
  },

  delete: async (id: string): Promise<void> => {
    const studioId = getStudioIdOrThrow();
    const docRef = doc(db, 'studios', studioId, 'packages', id);
    await deleteDoc(docRef);
  }
};

// ==========================================
// SYSTEM SETTINGS & BRANDING SERVICE
// ==========================================

export interface SystemBranding {
  applicationLogo?: string;
  updatedAt?: string;
}

export const dbSystemSettings = {
  subscribeBranding: (callback: (branding: SystemBranding | null) => void) => {
    const docRef = doc(db, 'system_settings', 'branding');
    return onSnapshot(
      docRef,
      (docSnap) => {
        if (docSnap.exists()) {
          callback(docSnap.data() as SystemBranding);
        } else {
          callback(null);
        }
      },
      (err) => {
        console.warn("System branding fetch warning:", err?.message || err);
        callback(null);
      }
    );
  },

  getBranding: async (): Promise<SystemBranding | null> => {
    try {
      const docRef = doc(db, 'system_settings', 'branding');
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        return docSnap.data() as SystemBranding;
      }
    } catch (err) {
      console.warn("Failed to get system branding:", err);
    }
    return null;
  },

  saveApplicationLogo: async (applicationLogo: string): Promise<void> => {
    const docRef = doc(db, 'system_settings', 'branding');
    await setDoc(docRef, cleanUndefined({
      applicationLogo,
      updatedAt: new Date().toISOString()
    }), { merge: true });
  }
};

// ==========================================
// 7. SUPER ADMIN PAYMENT SETTINGS & SUBSCRIPTION VERIFICATION SERVICE
// ==========================================

export const DEFAULT_PLATFORM_PAYMENT_SETTINGS: PlatformPaymentSettings = {
  upiId: '',
  accountHolderName: '',
  bankName: '',
  accountNumber: '',
  ifscCode: '',
  branchName: '',
  qrCodeUrl: '',
  paymentInstructions:
    '1. Complete payment using the UPI QR code, UPI ID, or Bank Transfer details above.\n2. Copy the 12-digit UTR / Transaction ID from your payment app.\n3. Upload a clear screenshot of the payment confirmation and submit for verification.',
  upiEnabled: true,
  bankTransferEnabled: true
};

export const dbPlatformPayments = {
  subscribePaymentSettings: (callback: (settings: PlatformPaymentSettings) => void) => {
    const docRef = doc(db, 'platform_settings', 'payment_settings');
    return onSnapshot(
      docRef,
      (docSnap) => {
        if (docSnap.exists()) {
          callback({
            ...DEFAULT_PLATFORM_PAYMENT_SETTINGS,
            ...(docSnap.data() as Partial<PlatformPaymentSettings>)
          });
        } else {
          callback({ ...DEFAULT_PLATFORM_PAYMENT_SETTINGS });
        }
      },
      (err) => {
        console.warn('Platform payment settings fetch warning:', err?.message || err);
        callback({ ...DEFAULT_PLATFORM_PAYMENT_SETTINGS });
      }
    );
  },

  getPaymentSettings: async (): Promise<PlatformPaymentSettings> => {
    try {
      const docRef = doc(db, 'platform_settings', 'payment_settings');
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        return {
          ...DEFAULT_PLATFORM_PAYMENT_SETTINGS,
          ...(docSnap.data() as Partial<PlatformPaymentSettings>)
        };
      }
    } catch (err) {
      console.warn('Failed to fetch platform payment settings:', err);
    }
    return { ...DEFAULT_PLATFORM_PAYMENT_SETTINGS };
  },

  savePaymentSettings: async (
    settings: PlatformPaymentSettings,
    adminEmail: string
  ): Promise<void> => {
    const docRef = doc(db, 'platform_settings', 'payment_settings');
    const now = new Date().toISOString();
    await setDoc(
      docRef,
      cleanUndefined({
        ...settings,
        upiId: (settings.upiId || '').trim(),
        accountHolderName: (settings.accountHolderName || '').trim(),
        bankName: (settings.bankName || '').trim(),
        accountNumber: (settings.accountNumber || '').trim(),
        ifscCode: (settings.ifscCode || '').trim().toUpperCase(),
        branchName: (settings.branchName || '').trim(),
        paymentInstructions: (settings.paymentInstructions || '').trim(),
        updatedBy: adminEmail || 'admin@lensmaster.com',
        updatedAt: now
      }),
      { merge: true }
    );
    await dbAdmin.logAction(
      'PAYMENT_SETTINGS_UPDATED',
      `Super Admin updated platform UPI/Bank payment settings (UPI: ${settings.upiEnabled ? 'ON' : 'OFF'}, Bank: ${settings.bankTransferEnabled ? 'ON' : 'OFF'})`
    );
  },

  subscribeStudioPayments: (
    studioId: string,
    callback: (payments: SubscriptionPaymentRecord[]) => void
  ) => {
    if (!studioId || studioId === 'admin') {
      callback([]);
      return () => {};
    }
    const q = query(
      collection(db, 'subscription_payments'),
      where('studioId', '==', studioId)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list: SubscriptionPaymentRecord[] = [];
        snap.forEach((d) => {
          list.push({ id: d.id, ...(d.data() as Omit<SubscriptionPaymentRecord, 'id'>) });
        });
        list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        callback(list);
      },
      (err) => {
        console.warn('Studio subscription payments listener error:', err?.message || err);
        callback([]);
      }
    );
  },

  subscribeAllPaymentRequests: (
    callback: (payments: SubscriptionPaymentRecord[]) => void
  ) => {
    const colRef = collection(db, 'subscription_payments');
    return onSnapshot(
      colRef,
      (snap) => {
        const list: SubscriptionPaymentRecord[] = [];
        snap.forEach((d) => {
          list.push({ id: d.id, ...(d.data() as Omit<SubscriptionPaymentRecord, 'id'>) });
        });
        list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        callback(list);
      },
      (err) => {
        console.error('Admin subscription payment requests listener error:', err);
        callback([]);
      }
    );
  },

  getAllPaymentRequests: async (): Promise<SubscriptionPaymentRecord[]> => {
    const colRef = collection(db, 'subscription_payments');
    const snap = await getDocs(colRef);
    const list: SubscriptionPaymentRecord[] = [];
    snap.forEach((d) => {
      list.push({ id: d.id, ...(d.data() as Omit<SubscriptionPaymentRecord, 'id'>) });
    });
    list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return list;
  },

  submitPaymentRequest: async (payload: {
    studioId: string;
    studioName: string;
    studioEmail?: string;
    studioMobile?: string;
    planId: string;
    planName: string;
    billingDuration: SubscriptionBillingDuration;
    billingDurationLabel: string;
    validityDays: number;
    amount: number;
    paymentMethod: 'upi' | 'bank_transfer';
    transactionId: string;
    paymentProofUrl: string;
    paymentProofFileName?: string;
    paymentProofType?: string;
    paymentDate: string;
  }): Promise<string> => {
    const currentUser = auth?.currentUser;
    if (!currentUser) {
      throw new Error('You must be signed in to submit a subscription payment.');
    }

    const normalizedUtr = payload.transactionId.trim().toUpperCase();
    if (normalizedUtr.length < 4) {
      throw new Error('Please enter a valid Transaction ID / UTR (minimum 4 characters).');
    }
    if (!payload.paymentProofUrl) {
      throw new Error('Please upload your payment proof screenshot or receipt.');
    }
    if (!(payload.amount > 0)) {
      throw new Error('Selected plan payable amount must be greater than zero.');
    }

    // Prevent duplicate pending verification or duplicate UTR reuse for this studio
    const existingSnap = await getDocs(
      query(
        collection(db, 'subscription_payments'),
        where('studioId', '==', payload.studioId)
      )
    );
    let hasPending = false;
    let hasDuplicateUtr = false;
    existingSnap.forEach((d) => {
      const rec = d.data() as SubscriptionPaymentRecord;
      if (rec.status === 'pending') {
        hasPending = true;
      }
      if (
        rec.status !== 'rejected' &&
        (rec.transactionId || '').trim().toUpperCase() === normalizedUtr
      ) {
        hasDuplicateUtr = true;
      }
    });

    if (hasPending) {
      throw new Error(
        'A payment verification request is already pending for your studio. Please wait for Super Admin review.'
      );
    }
    if (hasDuplicateUtr) {
      throw new Error(
        `Transaction ID / UTR "${normalizedUtr}" has already been submitted. Please use a unique transaction reference.`
      );
    }

    const now = new Date().toISOString();
    const docRef = doc(collection(db, 'subscription_payments'));
    await setDoc(
      docRef,
      cleanUndefined({
        id: docRef.id,
        studioId: payload.studioId,
        studioName: payload.studioName,
        studioEmail: payload.studioEmail || currentUser.email || '',
        studioMobile: payload.studioMobile || '',
        planId: payload.planId,
        planName: payload.planName,
        billingDuration: payload.billingDuration,
        billingDurationLabel: payload.billingDurationLabel,
        validityDays: payload.validityDays,
        amount: Number(payload.amount),
        paymentMethod: payload.paymentMethod,
        transactionId: normalizedUtr,
        paymentProofUrl: payload.paymentProofUrl,
        paymentProofFileName: payload.paymentProofFileName || 'payment-proof',
        paymentProofType: payload.paymentProofType || 'image/jpeg',
        paymentDate: payload.paymentDate || now.split('T')[0],
        status: 'pending',
        submittedByUid: currentUser.uid,
        submittedByEmail: currentUser.email || '',
        createdAt: now,
        updatedAt: now
      })
    );
    return docRef.id;
  },

  approvePaymentRequest: async (
    paymentId: string,
    adminEmail: string,
    adminNotes?: string
  ): Promise<{
    receiptNumber: string;
    subscriptionStartDate: string;
    subscriptionExpiryDate: string;
  }> => {
    const payRef = doc(db, 'subscription_payments', paymentId);

    const result = await runTransaction(db, async (tx) => {
      const paySnap = await tx.get(payRef);
      if (!paySnap.exists()) {
        throw new Error('Payment request record not found.');
      }
      const payData = paySnap.data() as SubscriptionPaymentRecord;
      if (payData.status !== 'pending') {
        throw new Error(
          `This payment has already been ${payData.status} and cannot be verified again.`
        );
      }

      const studioRef = doc(db, 'studios', payData.studioId);
      const studioSnap = await tx.get(studioRef);
      if (!studioSnap.exists()) {
        throw new Error(`Target studio (${payData.studioId}) record does not exist.`);
      }
      const studioData = studioSnap.data() as any;

      const now = new Date();
      const startIso = now.toISOString();

      // If studio already has an active paid plan not expired yet, extend from current expiry; otherwise from now
      let anchorDate = now;
      if (
        studioData?.subscriptionStatus === 'active' &&
        studioData?.plan &&
        !String(studioData.plan).toLowerCase().includes('trial') &&
        studioData?.subscriptionExpiryDate
      ) {
        const existingExpiry = new Date(studioData.subscriptionExpiryDate);
        if (!Number.isNaN(existingExpiry.getTime()) && existingExpiry > now) {
          anchorDate = existingExpiry;
        }
      }

      const validityDays = Number(payData.validityDays) > 0 ? Number(payData.validityDays) : 30;
      const expiryDate = new Date(anchorDate.getTime() + validityDays * 24 * 60 * 60 * 1000);
      const expiryIso = expiryDate.toISOString();

      const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
      const receiptNumber = `SUB-RCP-${ym}-${paymentId.slice(0, 6).toUpperCase()}`;

      const planLower = (payData.planId || payData.planName || '').toLowerCase();
      const isPremium = planLower.includes('premium') || planLower.includes('enterprise');

      tx.update(
        payRef,
        cleanUndefined({
          status: 'approved',
          verifiedBy: adminEmail || 'admin@lensmaster.com',
          verifiedAt: startIso,
          receiptNumber,
          subscriptionStartDate: startIso,
          subscriptionExpiryDate: expiryIso,
          adminNotes: (adminNotes || '').trim() || undefined,
          updatedAt: startIso
        })
      );

      tx.update(
        studioRef,
        cleanUndefined({
          plan: payData.planId || payData.planName,
          isPremium,
          subscriptionStatus: 'active',
          subscriptionStartDate: startIso,
          subscriptionExpiryDate: expiryIso,
          lastPaymentId: paymentId,
          lastReceiptNumber: receiptNumber,
          updatedAt: startIso
        })
      );

      return {
        studioId: payData.studioId,
        studioName: payData.studioName,
        planName: payData.planName,
        amount: payData.amount,
        transactionId: payData.transactionId,
        receiptNumber,
        subscriptionStartDate: startIso,
        subscriptionExpiryDate: expiryIso
      };
    });

    await dbAdmin.logAction(
      'SUBSCRIPTION_PAYMENT_APPROVED',
      `Approved payment ${result.receiptNumber} (UTR: ${result.transactionId}, ₹${result.amount}) for studio ${result.studioName} (${result.studioId}) — activated ${result.planName}`
    );

    return {
      receiptNumber: result.receiptNumber,
      subscriptionStartDate: result.subscriptionStartDate,
      subscriptionExpiryDate: result.subscriptionExpiryDate
    };
  },

  rejectPaymentRequest: async (
    paymentId: string,
    adminEmail: string,
    rejectionReason: string
  ): Promise<void> => {
    const cleanReason = (rejectionReason || '').trim();
    if (cleanReason.length < 3) {
      throw new Error('Please provide a clear rejection reason so the studio can resubmit.');
    }

    const payRef = doc(db, 'subscription_payments', paymentId);
    const meta = await runTransaction(db, async (tx) => {
      const paySnap = await tx.get(payRef);
      if (!paySnap.exists()) {
        throw new Error('Payment request record not found.');
      }
      const payData = paySnap.data() as SubscriptionPaymentRecord;
      if (payData.status !== 'pending') {
        throw new Error(
          `This payment has already been ${payData.status} and cannot be rejected.`
        );
      }
      const now = new Date().toISOString();
      tx.update(
        payRef,
        cleanUndefined({
          status: 'rejected',
          rejectionReason: cleanReason,
          verifiedBy: adminEmail || 'admin@lensmaster.com',
          verifiedAt: now,
          updatedAt: now
        })
      );
      return {
        studioId: payData.studioId,
        studioName: payData.studioName,
        transactionId: payData.transactionId,
        amount: payData.amount
      };
    });

    await dbAdmin.logAction(
      'SUBSCRIPTION_PAYMENT_REJECTED',
      `Rejected payment (UTR: ${meta.transactionId}, ₹${meta.amount}) for studio ${meta.studioName} (${meta.studioId}). Reason: ${cleanReason}`
    );
  }
};

export interface SubscriptionPlansSettingsDoc {
  plans: SubscriptionPlanConfig[];
  updatedAt?: string;
  updatedBy?: string;
}

const SUBSCRIPTION_PLANS_DOC_REF = () => doc(db, 'platform_settings', 'subscription_plans');

export const dbSubscriptionPlans = {
  subscribe: (
    onChange: (plans: SubscriptionPlanConfig[], meta: { updatedAt?: string; updatedBy?: string }) => void
  ) => {
    return onSnapshot(
      SUBSCRIPTION_PLANS_DOC_REF(),
      (snap) => {
        if (!snap.exists()) {
          onChange(DEFAULT_SUBSCRIPTION_PLANS, {});
          return;
        }
        const data = snap.data() as SubscriptionPlansSettingsDoc;
        onChange(normalizeSubscriptionPlans(data?.plans), {
          updatedAt: data?.updatedAt,
          updatedBy: data?.updatedBy
        });
      },
      (err) => {
        console.warn('Could not subscribe to subscription_plans, falling back to defaults:', err);
        onChange(DEFAULT_SUBSCRIPTION_PLANS, {});
      }
    );
  },

  getAll: async (): Promise<{ plans: SubscriptionPlanConfig[]; updatedAt?: string; updatedBy?: string }> => {
    const snap = await getDoc(SUBSCRIPTION_PLANS_DOC_REF());
    if (!snap.exists()) {
      return { plans: DEFAULT_SUBSCRIPTION_PLANS };
    }
    const data = snap.data() as SubscriptionPlansSettingsDoc;
    return {
      plans: normalizeSubscriptionPlans(data?.plans),
      updatedAt: data?.updatedAt,
      updatedBy: data?.updatedBy
    };
  },

  save: async (plans: SubscriptionPlanConfig[], adminEmail: string): Promise<SubscriptionPlanConfig[]> => {
    const normalized = normalizeSubscriptionPlans(plans);
    const now = new Date().toISOString();
    const payload: SubscriptionPlansSettingsDoc = {
      plans: normalized,
      updatedAt: now,
      updatedBy: adminEmail || 'admin@lensmaster.com'
    };
    await setDoc(SUBSCRIPTION_PLANS_DOC_REF(), cleanUndefined(payload), { merge: true });

    await dbAdmin.logAction(
      'SUBSCRIPTION_PLANS_UPDATED',
      `Updated ${normalized.length} subscription plans and pricing/discount settings by ${adminEmail || 'admin'}`
    );

    return normalized;
  },

  resetDefaults: async (adminEmail: string): Promise<SubscriptionPlanConfig[]> => {
    const freshDefaults = DEFAULT_SUBSCRIPTION_PLANS.map((p) => ({
      ...p,
      features: [...p.features]
    }));
    return dbSubscriptionPlans.save(freshDefaults, adminEmail);
  }
};
