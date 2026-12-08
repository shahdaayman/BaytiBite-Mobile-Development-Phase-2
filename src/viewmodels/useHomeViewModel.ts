import { useAppStateRepository } from '../repositories/AppStateRepository';
import {Ionicons} from '@expo/vector-icons';
import type {ComponentProps} from 'react';

import { useCartViewModel } from './useCartViewModel';
export function useHomeViewModel() {
  const {state,kitchens,categories,featuredMeal,popularMeals,catalogStatus,catalogError,loadCatalog}=useAppStateRepository();
  const { cartCount } = useCartViewModel();
  const categoryIcons:Record<string,ComponentProps<typeof Ionicons>['name']>={Healthy:'leaf-outline',Pasta:'pizza-outline',Grilled:'flame-outline',Desserts:'ice-cream-outline'};
  const address=state.address.trim();const locationLabel=!address?'Select delivery address':address.length<=34?address:`${address.slice(0,31)}...`;
  return {cartCount,featuredMeal,featuredKitchen:kitchens[0],popularMeals,categories:categories.map(label=>({label,icon:categoryIcons[label]??'restaurant-outline'})),locationLabel,catalogStatus,catalogError,retryCatalog:()=>{void loadCatalog().catch(()=>{})}};
}
