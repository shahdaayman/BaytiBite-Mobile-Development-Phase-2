import { useAppStateRepository } from '../repositories/AppStateRepository';
import { useState } from 'react';

import { useCartViewModel } from './useCartViewModel';
import { useFavoritesViewModel } from './useFavoritesViewModel';

export function useMealDetailsViewModel(mealId?: string) {
  const {meals,catalogStatus,catalogError,loadCatalog}=useAppStateRepository();
  const meal=meals.find(item=>item.id===mealId);
  const [quantity, setQuantity] = useState(1);
  const cart = useCartViewModel();
  const favorites = useFavoritesViewModel();
  return {
    meal,
    quantity,
    catalogStatus,catalogError,retryCatalog:()=>{void loadCatalog().catch(()=>{})},
    total: (meal?.price??0)*quantity,
    increment: () => setQuantity((value) => value + 1),
    decrement: () => setQuantity((value) => Math.max(1, value - 1)),
    addToCart:()=>meal?.available?cart.addToCart(meal.id,quantity):false,
    favorite:meal?favorites.isFavorite(meal.id):false,
    toggleFavorite:()=>{if(meal)favorites.toggleFavorite(meal.id)},
  };
}
