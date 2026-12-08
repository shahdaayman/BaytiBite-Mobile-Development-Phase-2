export type Meal = {
  id: string;
  name: string;
  cookId: string;
  cook: string;
  price: number;
  rating: number | null;
  reviews: number;
  category: string;
  image: string;
  description: string;
  ingredients: string[];
  tags: string[];
  available: boolean;
};
export type Kitchen = {
  id: string;
  name: string;
  avatar: string;
  banner: string;
  verified: boolean;
  completedOrders: number;
  dishCount: number;
  years: number;
  description: string;
  rating: number | null;
  reviews: number;
};
export type Review = {id:string;rating:number;comment:string|null;createdAt:string;updatedAt:string;user:{id:string;name:string}};
export type EligibleReviewItem = {orderId:string;mealId:string;mealName:string;mealImage:string;placedAt:string;review:{id:string;rating:number;comment:string|null}|null};
export type CartItem = { mealId: string; quantity: number };
export type OrderStatus =
  'Confirmed' | 'Preparing' | 'Out for delivery' | 'Delivered' | 'Cancelled';
export type Order = {
  id: string;
  items: CartItem[];
  total: number;
  placedAt: string;
  status: OrderStatus;
  payment: 'Cash on delivery' | 'Card';
  address: string;
  subtotal: number;
  deliveryFee: number;
  estimatedMinMinutes: number;
  estimatedMaxMinutes: number;
  statusHistory: {previousStatus:string;newStatus:string;createdAt:string}[];
  rider: {name:string;phone:string}|null;
};
export type CheckoutQuote={subtotal:number;deliveryFee:number;total:number;estimatedMinMinutes:number;estimatedMaxMinutes:number};
export type AppState = {
  cart: CartItem[];
  favorites: string[];
  orders: Order[];
  userName: string;
  address: string;
  payment: 'Cash on delivery' | 'Card';
};
