import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { MealCard } from '../src/components/MealCard';
import { Header, Screen } from '../src/components/ui';
import { useFavoritesViewModel } from '../src/viewmodels/useFavoritesViewModel';
import {CatalogState} from '../src/components/CatalogState';

export default function Favorites() {
  const vm=useFavoritesViewModel();
  const {favoriteMeals}=vm;

  return (
    <Screen>
      <Header title="My Favorites" back />
      {vm.catalogStatus!=='success'?<CatalogState status={vm.catalogStatus} error={vm.catalogError} retry={vm.retryCatalog}/>:null}
      {vm.catalogStatus==='success'?(
      <View className="px-5">
        {favoriteMeals.map((meal) => (
          <MealCard key={meal.id} meal={meal} horizontal />
        ))}
        {!favoriteMeals.length && (
          <View className="items-center py-20">
            <Ionicons name="heart-outline" size={56} color="#A1988C" />
            <Text className="mt-4 text-xl font-bold text-ink">
              No favorites yet
            </Text>
            <Text className="mt-1 text-center text-[#6E675E]">
              Tap the heart on a meal to save it here.
            </Text>
            <Pressable
              onPress={() => router.push('/(tabs)/search')}
              className="mt-6 rounded-2xl bg-orange px-8 py-4"
            >
              <Text className="font-bold text-white">Browse meals</Text>
            </Pressable>
          </View>
        )}
      </View>
      ):null}
    </Screen>
  );
}
