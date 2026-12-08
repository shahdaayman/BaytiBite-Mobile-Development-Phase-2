import { cartTotal as calculateCartTotal } from '../utils/validation';
import { useMemo } from 'react';

import { useAppStateRepository } from '../repositories/AppStateRepository';

export function useCartViewModel() {
  const {meals,hydrated,catalogStatus,catalogError,loadCatalog}=useAppStateRepository();
  const { state, setState } = useAppStateRepository();
  const cartCount = useMemo(
    () => state.cart.reduce((total, item) => total + item.quantity, 0),
    [state.cart, meals],
  );
  const cartTotal = useMemo(
    () => calculateCartTotal(state.cart, meals),
    [state.cart, meals],
  );
  const cartItems = useMemo(
    () =>
      state.cart.flatMap((item) => {
        const meal = meals.find((candidate) => candidate.id === item.mealId);
        return meal ? [{ ...item, meal }] : [];
      }),
    [state.cart, meals],
  );
  const hasUnavailableItems=cartItems.some(item=>!item.meal.available)||cartItems.length!==state.cart.length;

  return {
    cart: state.cart,
    cartItems,
    cartCount,
    cartTotal,
    hasUnavailableItems,
    catalogStatus:hydrated?catalogStatus:'loading' as const,catalogError,retryCatalog:()=>{void loadCatalog().catch(()=>{})},
    addToCart(mealId: string, quantity = 1) {
      if(!meals.find(meal=>meal.id===mealId)?.available)return false;
      setState((current) => ({
        ...current,
        cart: current.cart.some((item) => item.mealId === mealId)
          ? current.cart.map((item) =>
              item.mealId === mealId
                ? { ...item, quantity: item.quantity + quantity }
                : item,
            )
          : [...current.cart, { mealId, quantity }],
      }));
      return true;
    },
    updateQuantity(mealId: string, delta: number) {
      if(delta>0&&!meals.find(meal=>meal.id===mealId)?.available)return;
      setState((current) => ({
        ...current,
        cart: current.cart
          .map((item) =>
            item.mealId === mealId
              ? { ...item, quantity: item.quantity + delta }
              : item,
          )
          .filter((item) => item.quantity > 0),
      }));
    },
  };
}
