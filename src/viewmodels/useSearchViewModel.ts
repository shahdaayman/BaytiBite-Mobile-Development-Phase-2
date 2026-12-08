import { useAppStateRepository } from '../repositories/AppStateRepository';
import { useMemo, useState } from 'react';


export function useSearchViewModel(initialCategory='All') {
  const {meals,categories,catalogStatus,catalogError,loadCatalog}=useAppStateRepository();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(initialCategory);
  const [maxPrice, setMaxPrice] = useState<number|null>(null);
  const availableMeals=useMemo(()=>meals.filter(meal=>meal.available),[meals]);
  const priceOptions=useMemo(()=>[...new Set(availableMeals.map(meal=>meal.price))].sort((a,b)=>a-b),[availableMeals]);
  const filteredMeals = useMemo(
    () =>
      availableMeals.filter(
        (meal) =>
          (category === 'All' || meal.category === category) &&
          (maxPrice===null||meal.price<=maxPrice) &&
          `${meal.name} ${meal.cook} ${meal.category}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [query,category,maxPrice,availableMeals],
  );
  return {
    query,
    setQuery,
    category,
    setCategory,
    maxPrice,
    setMaxPrice,
    filteredMeals,
    categories,priceOptions,
    catalogStatus,catalogError,retryCatalog:()=>{void loadCatalog().catch(()=>{})},
  };
}
