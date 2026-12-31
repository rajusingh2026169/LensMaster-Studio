export interface Customer {
  id: string;
  customerId?: string; // Auto-generated ID e.g. CUS-0001
  name: string;
  phone: string;
  whatsappNumber?: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  notes?: string;
  createdAt: string; // ISO String
}

export interface StatusHistoryItem {
  id?: string;
  fromStatus?: string;
  toStatus: string;
  timestamp: string; // ISO String
  updatedBy: string; // user email / name
  notes?: string;
}

export type JobType = 'studio_shoot' | 'printing_press';

export type BookingStatus = 
  | 'pending' 
  | 'assigned' 
  | 'shooting_started' 
  | 'editing' 
  | 'album_designing' 
  | 'printing' 
  | 'ready_for_delivery' 
  | 'delivered' 
  | 'cancelled'
  | 'designing'
  | 'completed';

export type EmployeeRole = 
  | 'photographer' 
  | 'cinematographer' 
  | 'drone_operator' 
  | 'video_editor' 
  | 'photo_editor' 
  | 'album_designer' 
  | 'printing_operator' 
  | 'driver' 
  | 'helper';

export interface Employee {
  id: string;
  employeeCustomId?: string; // Auto-generated ID e.g. EMP-101
  name: string;
  fatherName?: string;
  dob?: string;
  gender?: 'Male' | 'Female' | 'Other';
  photoUrl?: string;
  phone: string;
  altPhone?: string;
  email?: string;
  address?: string;
  aadhaarNumber?: string;
  panNumber?: string;
  role: EmployeeRole;
  department?: 'Photographer' | 'Designer' | 'Printer Operator' | 'Office Staff' | string;
  designation?: string;
  joiningDate?: string;
  employmentType?: 'Full Time' | 'Part Time' | 'Freelance' | string;
  shift?: string;
  workingHours?: string;
  skills: string[]; // e.g. ['Portrait', 'Drone', 'Lighting']
  experience: string; // e.g. '5 Years'
  salary: number;
  status: 'available' | 'assigned' | 'busy' | 'leave' | 'on_leave' | 'offline';
  employeeStatus?: 'Active' | 'Inactive';
  assignedTeamId?: string;
  assignedTeamName?: string;
  updatedBy?: string;
  history?: StatusHistoryItem[];
  createdAt: string; // ISO String
  updatedAt: string; // ISO String
}

export interface Team {
  id: string;
  name: string; // e.g., 'Team Alpha', 'Team Wedding'
  leaderId: string; // Employee ID of leader
  leaderName?: string;
  memberIds: string[]; // Array of Employee IDs
  memberNames?: string[];
  mobileNumber: string;
  status: 'active' | 'inactive';
  availability: 'available' | 'busy' | 'on_event' | 'on_leave';
  updatedBy?: string;
  history?: StatusHistoryItem[];
  createdAt: string; // ISO String
  updatedAt: string; // ISO String
}

export interface CustomerRequirements {
  eventType: string; // Wedding, Pre-Wedding, Birthday, Party, Corporate, etc.
  eventName?: string;
  eventDate: string; // YYYY-MM-DD
  eventEndDate?: string; // YYYY-MM-DD
  eventTime: string; // e.g. 10:00 AM
  eventStartTime?: string; // HH:mm
  eventEndTime?: string; // HH:mm
  venue: string;
  venueAddress?: string;
  numberOfDays: number;
  numberOfCameras: number;
  droneRequired: boolean;
  ledWallRequired: boolean;
  craneRequired: boolean;
  liveStreamingRequired: boolean;
  photoEditingRequired: boolean;
  albumDesignRequired: boolean;
  albumPrintingRequired: boolean;
  videoEditingRequired: boolean;
  highlightReelRequired: boolean;
  requiredDeliveryDate: string; // YYYY-MM-DD
  specialInstructions?: string;
}

export interface BookingScheduleDates {
  bookingDate?: string; // YYYY-MM-DD
  eventDate?: string; // YYYY-MM-DD
  eventEndDate?: string; // YYYY-MM-DD
  shootingStartDate?: string; // YYYY-MM-DD
  shootingEndDate?: string; // YYYY-MM-DD
  editingStartDate?: string; // YYYY-MM-DD
  firstPreviewDeliveryDate?: string; // YYYY-MM-DD
  finalPhotoDeliveryDate?: string; // YYYY-MM-DD
  finalVideoDeliveryDate?: string; // YYYY-MM-DD
  albumSubmissionDate?: string; // YYYY-MM-DD
  albumDeliveryDate?: string; // YYYY-MM-DD
  finalProjectDeliveryDate?: string; // YYYY-MM-DD
}

export interface BookingServiceItem {
  id: string;
  serviceName: string;
  quantity: number;
  price: number;
  workStartDate?: string; // YYYY-MM-DD
  expectedCompletionDate?: string; // YYYY-MM-DD
  deliveryDate?: string; // YYYY-MM-DD
  workNotes?: string;
}

export type ProgramType =
  | 'Wedding'
  | 'Engagement'
  | 'Reception'
  | 'Haldi'
  | 'Mehndi'
  | 'Birthday'
  | 'Anniversary'
  | 'Pre-Wedding'
  | 'Maternity'
  | 'Baby Shoot'
  | 'Corporate Event'
  | 'Other';

export interface BookingProgramItem {
  id: string;
  programType: ProgramType | string;
  programName: string;
  brideName?: string;
  groomName?: string;
  contactPersonName?: string;
  venue?: string;
  venueAddress?: string;
  programDate?: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  services?: string[];
  customServices?: string;
  description?: string;
  specialInstructions?: string;
}

export interface BookingReferenceFile {
  id: string;
  name: string;
  url: string;
  type: string;
  sizeBytes?: number;
  uploadedAt: string;
}

export interface BookingCustomRequirement {
  id: string;
  category?: string;
  title: string;
  details?: string;
}

export interface BookingCustomerRequirements {
  photographyRequirements: string[];
  otherPhotographyNotes?: string;
  videographyRequirements: string[];
  otherVideographyNotes?: string;
  albumRequired: boolean;
  numberOfAlbums?: number;
  albumSize?: string;
  albumPages?: string;
  numberOfSelectedPhotos?: number;
  photoFrames?: string;
  frameSizes?: string;
  otherPrintingRequirements?: string;
  numberOfEditedPhotos?: number;
  rawPhotosRequired: boolean;
  rawFootageRequired: boolean;
  numberOfReels?: number;
  videoDuration?: string;
  videoFormat?: string;
  specialCustomerDemands?: string;
  referenceFiles?: BookingReferenceFile[];
  customRequirements?: BookingCustomRequirement[];
}

export interface TeamAssignment {
  teamId?: string;
  teamName?: string;
  teamLeaderId?: string;
  teamLeaderName?: string;
  photographerIds?: string[];
  photographerNames?: string[];
  cinematographerIds?: string[];
  cinematographerNames?: string[];
  droneOperatorId?: string;
  droneOperatorName?: string;
  videoEditorId?: string;
  videoEditorName?: string;
  photoEditorId?: string;
  photoEditorName?: string;
  albumDesignerId?: string;
  albumDesignerName?: string;
  driverId?: string;
  driverName?: string;
  helperId?: string;
  helperName?: string;
  assignedEmployeeIds?: string[]; // Consolidated array for double-booking checks
}

export type ProgressStatus = 'not_started' | 'in_progress' | 'completed';

export interface OrderProgress {
  eventProgress: ProgressStatus;
  editingProgress: ProgressStatus;
  printingProgress: ProgressStatus;
  deliveryStatus: 'pending' | 'ready' | 'delivered';
  updatedAt?: string;
}

export type BookingPaymentStatus = 'unpaid' | 'advance_received' | 'partially_paid' | 'paid';

export interface Booking {
  id: string;
  studioId?: string;
  bookingNumber?: string; // e.g. ORD-XXXXXX
  customerId: string;
  customerName: string;
  customerPhone: string;
  alternatePhone?: string;
  jobType: JobType;
  subType: string; // e.g. Flex Banner, Passport Photo, Wedding Card, Event Video
  description?: string;
  bookingDate: string; // YYYY-MM-DD
  eventDate?: string; // YYYY-MM-DD
  eventEndDate?: string; // YYYY-MM-DD
  deliveryDate: string; // YYYY-MM-DD
  eventName?: string;
  venueAddress?: string;
  eventStartTime?: string; // HH:mm
  eventEndTime?: string; // HH:mm
  scheduleDates?: BookingScheduleDates;
  services?: BookingServiceItem[];
  programs?: BookingProgramItem[];
  detailedRequirements?: BookingCustomerRequirements;
  internalStudioNotes?: string;
  status: BookingStatus;
  subtotalAmount?: number;
  discountAmount?: number;
  gstRate?: number;
  gstAmount?: number;
  paymentDate?: string; // YYYY-MM-DD
  paymentMode?: PaymentMethod;
  totalAmount: number;
  advancePaid: number;
  balanceDue: number;
  paymentStatus?: BookingPaymentStatus;
  notes?: string;
  // Customer Requirements & Team Assignment extensions
  requirements?: CustomerRequirements;
  assignment?: TeamAssignment;
  progress?: OrderProgress;
  updatedBy?: string;
  history?: StatusHistoryItem[];
  createdAt: string; // ISO String
  updatedAt: string; // ISO String
}

export interface CalendarItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string;
  type: 'event' | 'employee_leave' | 'team_booking' | 'delivery';
  status: 'available' | 'busy' | 'leave' | 'completed';
  entityId?: string; // bookingId, employeeId, teamId
  entityType?: 'booking' | 'employee' | 'team';
  details?: string;
  createdAt?: string;
}

export interface InvoiceItem {
  id: string;
  description: string;
  rate: number;
  qty: number;
  total: number;
}

export type PaymentStatus = 'unpaid' | 'partially_paid' | 'paid' | 'draft' | 'overdue' | 'cancelled';
export type InvoiceStatus = 'draft' | 'unpaid' | 'partially_paid' | 'paid' | 'overdue' | 'cancelled';
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer' | 'other';

export interface Invoice {
  id: string;
  studioId?: string;
  bookingId: string;
  customerId: string;
  customerName: string;
  invoiceNumber: string;
  items: InvoiceItem[];
  subtotal: number;
  discount: number;
  tax: number;
  gstRate?: number;
  grandTotal: number;
  paidAmount: number;
  paymentStatus: PaymentStatus;
  status?: InvoiceStatus;
  paymentMethod?: PaymentMethod;
  paymentTerms?: string;
  paymentInstructions?: string;
  notes?: string;
  invoiceDate: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  updatedBy?: string;
  history?: StatusHistoryItem[];
  createdAt: string; // ISO String
  updatedAt?: string;
}

export type ExpenseCategory = 
  | 'Electricity Bill'
  | 'Rent'
  | 'Internet Bill'
  | 'Salary'
  | 'Camera Equipment'
  | 'Printing Material'
  | 'Fuel'
  | 'Travel'
  | 'Marketing'
  | 'Maintenance'
  | 'Office Expense'
  | 'Other'
  | 'rent' 
  | 'electricity' 
  | 'materials' 
  | 'labor' 
  | 'misc'
  | string;

export interface Expense {
  id: string;
  expenseId?: string; // Auto-generated ID e.g. EXP-000001
  category: ExpenseCategory;
  expenseName?: string; // Expense Name
  vendorSupplier?: string; // Vendor / Supplier Name
  amount: number;
  date: string; // YYYY-MM-DD
  expenseDate?: string; // YYYY-MM-DD
  gstAmount?: number; // GST (Optional)
  gstRate?: number; // e.g. 5, 12, 18, 28
  gstNumber?: string; // Vendor GSTIN
  paymentMode?: 'Cash' | 'UPI' | 'Bank Transfer' | 'Card' | 'Cheque' | 'Net Banking' | string;
  description?: string;
  billUrl?: string; // Base64 or uploaded URL of Image/PDF
  billName?: string;
  billType?: string;
  createdAt: string; // ISO String
  updatedAt?: string;
  updatedBy?: string;
}

export type InventoryCategory = 
  | 'Album Sheet'
  | 'Photo Paper'
  | 'Frame'
  | 'Camera Battery'
  | 'Memory Card'
  | 'Pen Drive'
  | 'Flex Roll'
  | 'Vinyl Roll'
  | 'Ink'
  | 'Sticker Paper'
  | 'Mug Blank'
  | 'T-Shirt Blank'
  | 'Wedding Card Paper'
  | 'Xerox Paper'
  | 'Spiral Binding Material'
  | string;

export interface StockMovement {
  id: string;
  type: 'stock_in' | 'stock_out' | 'adjustment';
  quantity: number;
  date: string; // ISO String
  reason?: string;
  referenceNumber?: string;
  updatedBy?: string;
}

export interface InventoryItem {
  id: string;
  itemId?: string; // Auto-generated ID e.g. INV-000001
  categoryGroup?: 'Photography Materials' | 'Printing Press Materials' | 'General Supplies' | string;
  category?: InventoryCategory;
  itemName: string; // Material Name
  materialName?: string; // Alias
  quantity: number; // Current Stock
  currentStock?: number; // Alias
  minThreshold: number; // Minimum Stock Alert
  minStockAlert?: number; // Alias
  unit: string; // e.g. Pcs, Box, Roll, Packet, Liter, Sheet, Meter, etc.
  purchasePrice?: number; // Purchase Price
  sellingPrice?: number; // Selling Price (Optional)
  rate?: number; // Backward compatibility
  supplierName?: string; // Supplier / Vendor
  storageLocation?: string; // Storage Rack / Bin / Shelf
  description?: string;
  stockHistory?: StockMovement[];
  createdAt?: string; // ISO String
  updatedAt: string; // ISO String
  updatedBy?: string;
}

export type InquirySource =
  | 'qr'
  | 'QR'
  | 'walk_in'
  | 'phone'
  | 'whatsapp'
  | 'facebook'
  | 'instagram'
  | 'website'
  | 'reference'
  | 'direct'
  | 'manual'
  | 'Walk-in'
  | 'WhatsApp'
  | 'Facebook'
  | 'Instagram'
  | 'Website'
  | 'Reference';

export type InquiryStatus =
  | 'new'
  | 'new_inquiry'
  | 'viewed'
  | 'contact_later'
  | 'contacted'
  | 'follow_up'
  | 'quotation_sent'
  | 'negotiation'
  | 'confirmed'
  | 'not_interested'
  | 'cancelled';

export interface FollowUpLog {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  notes: string;
  status?: InquiryStatus;
  channel?: 'call' | 'whatsapp' | 'email' | 'visit' | 'other';
  completed?: boolean;
  completedAt?: string;
  createdBy?: string;
  loggedAt: string; // ISO String
}

export interface InquiryAttachment {
  id: string;
  name: string;
  url: string;
  type?: string;
  size?: string;
  uploadedAt: string;
}

export interface InquiryInternalNote {
  id: string;
  text: string;
  author: string;
  createdAt: string;
}

export interface Inquiry {
  id: string;
  studioId?: string;
  inquiryNumber: string; // e.g. INQ-20261221-1001
  inquiryDate: string; // YYYY-MM-DD
  customerName: string;
  mobileNumber: string;
  whatsappNumber?: string;
  email?: string;
  address?: string;
  eventType: string;
  eventCategory?: string;
  eventDate: string; // YYYY-MM-DD
  eventTime?: string;
  venue?: string;
  source: InquirySource;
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
  followUpTimeline?: FollowUpLog[];
  internalNotes?: InquiryInternalNote[];
  attachments?: InquiryAttachment[];
  status: InquiryStatus;
  followUpDate?: string; // YYYY-MM-DD
  followUpTime?: string; // HH:mm
  followUpNotes?: string;
  submittedFromPublic?: boolean;
  clientSubmissionToken?: string;
  viewedAt?: string;
  contactedAt?: string;
  convertedQuotationId?: string;
  convertedBookingId?: string;
  updatedBy?: string;
  history?: StatusHistoryItem[];
  createdAt: string; // ISO String
  updatedAt: string; // ISO String
}

export interface PublicCatalogCategory {
  id: string;
  name: string;
  description?: string;
  displayOrder: number;
}

export interface PublicCatalogService {
  id: string;
  name: string;
  categoryId?: string;
  categoryName: string;
  shortDescription?: string;
  fullDescription?: string;
  basePrice: number;
  sellingCost?: number;
  unit?: string;
  isFeatured?: boolean;
  popularBadge?: boolean;
}

export interface PublicCatalogPackage {
  id: string;
  packageName: string;
  description: string;
  packagePrice: number;
  discount: number;
  coverPhoto?: string;
  includedServices: StudioPackageItem[];
}

export interface PublicStudioCatalog {
  studioId: string;
  studioName: string;
  tagline?: string;
  logoUrl?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  city?: string;
  categories: PublicCatalogCategory[];
  services: PublicCatalogService[];
  packages: PublicCatalogPackage[];
  updatedAt: string;
}

export interface QuotationItem {
  id: string;
  serviceName: string;
  description?: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  discount: number;
  gstPercent: number;
  total: number;
}

export type QuotationStatus =
  | 'draft'
  | 'sent'
  | 'viewed'
  | 'countered'
  | 'revised'
  | 'accepted'
  | 'approved'
  | 'booked'
  | 'converted_to_booking'
  | 'converted'
  | 'rejected'
  | 'expired';

export interface QuotationEventScheduleItem {
  id: string;
  eventName: string;
  eventDate: string; // YYYY-MM-DD
  startTime?: string;
  endTime?: string;
  venue?: string;
  notes?: string;
}

export interface QuotationExpenseItem {
  id: string;
  title: string;
  category?: string;
  amount: number;
  notes?: string;
}

export interface QuotationPaymentInstallment {
  id: string;
  title: string;
  percentage?: number;
  amount: number;
  dueDate?: string; // YYYY-MM-DD
  status?: 'pending' | 'paid';
}

export interface QuotationCounterOffer {
  offeredAmount: number;
  notes?: string;
  requestedAt: string;
  requestedBy?: string;
  status?: 'pending' | 'accepted' | 'declined';
}

export interface QuotationFollowUp {
  id: string;
  followUpDate: string; // YYYY-MM-DD
  status: 'waiting_for_response' | 'followed_up' | 'rescheduled' | 'closed';
  notes: string;
  reminder: boolean;
  createdAt: string;
}

export interface Quotation {
  id: string;
  quotationNumber: string; // e.g. QUO-1001
  inquiryId?: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  whatsappNumber?: string;
  customerEmail?: string;
  customerAddress?: string;
  eventType: string;
  eventDate: string; // YYYY-MM-DD
  eventVenue?: string;
  eventSchedule?: QuotationEventScheduleItem[];
  eventExpenses?: QuotationExpenseItem[];
  selectedPackageId?: string;
  selectedPackageName?: string;
  packagePrice?: number;
  packageDeliverables?: string[];
  items: QuotationItem[];
  subTotal: number;
  totalDiscount: number;
  totalGst: number;
  grandTotal: number;
  paymentPlan?: QuotationPaymentInstallment[];
  termsAndConditions?: string;
  notes?: string;
  validUntilDate: string; // YYYY-MM-DD
  status: QuotationStatus;
  counterOffer?: QuotationCounterOffer;
  revisionCount?: number;
  followUps?: QuotationFollowUp[];
  convertedBookingId?: string;
  digitalSignatureUrl?: string;
  watermarkText?: string;
  updatedBy?: string;
  history?: StatusHistoryItem[];
  createdAt: string; // ISO String
  updatedAt: string; // ISO String
}

export type PaymentRecordStatus = 'advance_received' | 'partial_payment' | 'fully_paid' | 'refund' | 'advance' | 'partial' | 'full';

export interface PaymentRecord {
  id: string;
  studioId?: string;
  receiptNumber?: string; // e.g. RCP-202612-1042
  bookingId: string;
  bookingNumber?: string; // e.g. ORD-XXXXXX
  serviceTitle?: string;
  invoiceId?: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  amount: number;
  previousBalance?: number;
  remainingBalance?: number;
  orderTotalAmount?: number;
  paymentType: 'advance' | 'partial' | 'full';
  status?: PaymentRecordStatus;
  paymentMethod: PaymentMethod;
  transactionRef?: string;
  paymentDate: string; // YYYY-MM-DD
  notes?: string;
  collectedBy?: string;
  collectedByUid?: string;
  idempotencyKey?: string;
  updatedBy?: string;
  history?: StatusHistoryItem[];
  createdAt: string; // ISO String
}

export interface WorkOrder {
  id: string;
  orderNumber: string; // e.g. WO-1001
  bookingId: string;
  quotationId?: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  eventType: string;
  eventDate: string; // YYYY-MM-DD
  venue?: string;
  items: QuotationItem[];
  assignment?: TeamAssignment;
  progress: OrderProgress;
  status: 'scheduled' | 'in_production' | 'completed' | 'delivered' | BookingStatus;
  deliveryDate?: string;
  updatedBy?: string;
  history?: StatusHistoryItem[];
  createdAt: string; // ISO String
  updatedAt: string; // ISO String
}

export interface AttendanceRecord {
  id: string;
  employeeId: string; // Internal or Custom ID
  employeeName: string;
  date: string; // YYYY-MM-DD
  checkInTime?: string;
  checkOutTime?: string;
  workingHours?: number;
  status: 'Present' | 'Absent' | 'Late' | 'On Leave' | 'Half Day';
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SalaryRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  department?: string;
  designation?: string;
  month: string; // YYYY-MM
  basicSalary: number;
  bonus: number;
  incentive: number;
  deduction: number;
  advanceSalary: number;
  netSalary: number;
  paymentStatus: 'Paid' | 'Pending' | 'Partial';
  paymentDate?: string;
  paymentMethod?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string;
  leaveType: 'Casual Leave' | 'Sick Leave' | 'Paid Leave' | 'Emergency Leave';
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  approvedBy?: string;
  appliedOn: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeJobAssignment {
  id: string;
  employeeId: string;
  employeeName: string;
  title: string;
  category: 'Photography Booking' | 'Printing Order' | 'Designing Work' | 'Delivery Work';
  relatedId?: string; // booking or order ID
  assignedDate?: string;
  dueDate: string;
  priority: 'High' | 'Medium' | 'Low';
  status: 'Pending' | 'Working' | 'Completed';
  notes?: string;
  rating?: number; // 1 to 5
  createdAt: string;
  updatedAt: string;
}

// Studio Service Management Types
export interface ServiceCategory {
  id: string;
  name: string;
  status?: 'Active' | 'Inactive';
  description?: string;
  displayOrder: number;
  createdAt: string;
}

export interface ServiceVariant {
  id: string;
  variantName: string; // e.g. Basic, Standard, Premium, Luxury
  price: number;
  features: string[];
  duration?: string;
  numberOfPhotographers?: number;
  numberOfCameras?: number;
}

export interface StudioService {
  id: string;
  serialNo?: string; // e.g. '000001', '000009'
  name: string;
  categoryId: string;
  categoryName: string;
  serviceGroupId?: string;
  serviceGroupName?: string;
  investCost?: number; // Service Invest Cost
  sellingCost?: number; // Service Selling Cost
  taxRate?: number; // Tax Rate / GST
  shortDescription?: string;
  fullDescription?: string;
  thumbnailImage?: string;
  photos?: string[];
  basePrice: number;
  discount?: number;
  gst?: number; // e.g. 0, 5, 12, 18
  unit?: string; // 'Per Day' | 'Per Hour' | 'Per Event' | 'Per Piece' | 'Session' | 'Units' | 'Projects'
  minQuantity?: number;
  maxQuantity?: number;
  isAvailable?: boolean;
  isFeatured?: boolean;
  popularBadge?: boolean;
  serviceColor?: string;
  icon?: string;
  displayOrder?: number;
  status: 'active' | 'archived';
  variants?: ServiceVariant[];
  createdAt: string;
  updatedAt: string;
}

export interface StudioPackageItem {
  serviceId: string;
  serviceName: string;
  quantity: number;
  variantName?: string;
  unitPrice?: number;
}

export interface StudioPackage {
  id: string;
  packageName: string;
  includedServices: StudioPackageItem[];
  packagePrice: number;
  discount: number;
  coverPhoto?: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

// Super Admin Platform Payment & Subscription Verification Types
export interface PlatformPaymentSettings {
  upiId: string;
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  branchName: string;
  qrCodeUrl: string;
  paymentInstructions: string;
  upiEnabled: boolean;
  bankTransferEnabled: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export type SubscriptionPaymentStatus = 'pending' | 'approved' | 'rejected';

export type SubscriptionBillingDuration = '15_days' | '1_month' | '3_months' | '6_months' | '1_year';

export type SubscriptionDiscountType = 'none' | 'percent' | 'flat';

export interface SubscriptionPlanConfig {
  id: string;
  planId: string;
  name: string;
  audience: string;
  billingDuration: SubscriptionBillingDuration;
  durationLabel: string;
  validityDays: number;
  basePrice: number;
  discountType: SubscriptionDiscountType;
  discountValue: number;
  discountLabel?: string;
  badgeText?: string;
  isTrial?: boolean;
  isActive: boolean;
  sortOrder: number;
  limits: {
    clients: string;
    bookings: string;
    team: string;
  };
  features: string[];
}

export interface SubscriptionPaymentRecord {
  id: string;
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
  status: SubscriptionPaymentStatus;
  rejectionReason?: string;
  adminNotes?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  receiptNumber?: string;
  subscriptionStartDate?: string;
  subscriptionExpiryDate?: string;
  submittedByUid: string;
  submittedByEmail?: string;
  createdAt: string;
  updatedAt: string;
}


