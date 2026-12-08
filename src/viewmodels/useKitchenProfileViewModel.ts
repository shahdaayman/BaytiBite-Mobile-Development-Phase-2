import { useAppStateRepository } from '../repositories/AppStateRepository';


export function useKitchenProfileViewModel(kitchenId?: string) {
  const {kitchens,meals,catalogStatus,catalogError,loadCatalog}=useAppStateRepository();
  const kitchen=kitchens.find(item=>item.id===kitchenId);
  const kitchenMeals=kitchen?meals.filter(meal=>meal.cookId===kitchen.id&&meal.available):[];
  return {kitchen,kitchenMeals,catalogStatus,catalogError,retryCatalog:()=>{void loadCatalog().catch(()=>{})}};
}
