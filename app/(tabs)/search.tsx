import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, Text, View } from 'react-native';
import {useLocalSearchParams} from 'expo-router';
import { MealCard } from '../../src/components/MealCard';
import { Badge, Field, Header, Screen } from '../../src/components/ui';
import { useSearchViewModel } from '../../src/viewmodels/useSearchViewModel';
import {CatalogState} from '../../src/components/CatalogState';

export default function Search() {
  const params=useLocalSearchParams<{category?:string}>();
  const vm=useSearchViewModel(typeof params.category==='string'?params.category:'All');
  return (
    <Screen>
      <Header title="Search & Filter" />
      {vm.catalogStatus!=='success'?<CatalogState status={vm.catalogStatus} error={vm.catalogError} retry={vm.retryCatalog}/>:null}
      {vm.catalogStatus==='success'?(
      <View className="px-5">
        <Field
          value={vm.query}
          onChangeText={vm.setQuery}
          placeholder="Search meals, cuisines, or cooks"
        />
        <Text className="mb-2 mt-4 font-bold text-ink">Cuisine</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="mb-4"
          contentContainerClassName="pr-5"
        >
          <Pressable onPress={() => vm.setCategory('All')}>
            <Badge active={vm.category === 'All'}>All</Badge>
          </Pressable>
          {vm.categories.map((c) => (
            <Pressable key={c} onPress={() => vm.setCategory(c)}>
              <Badge active={vm.category === c}>{c}</Badge>
            </Pressable>
          ))}
        </ScrollView>
        <Text className="mb-2 font-bold text-ink">Maximum price</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="mb-5"
          contentContainerClassName="pr-5"
        >
          <Pressable onPress={()=>vm.setMaxPrice(null)}><Badge active={vm.maxPrice===null}>Any price</Badge></Pressable>
          {vm.priceOptions.map((p) => (
            <Pressable key={p} onPress={() => vm.setMaxPrice(p)}>
              <Badge active={vm.maxPrice === p}>Up to EGP {p}</Badge>
            </Pressable>
          ))}
        </ScrollView>
        <Text className="mb-3 text-sm text-[#6E675E]">
          {vm.filteredMeals.length} homemade meals
        </Text>
        {vm.filteredMeals.map((m) => (
          <MealCard key={m.id} meal={m} horizontal />
        ))}
        {!vm.filteredMeals.length && (
          <View className="items-center py-16">
            <Ionicons name="restaurant-outline" size={48} color="#6E675E" />
            <Text className="mt-3 font-bold text-ink">
              No meals match these filters
            </Text>
            <Text className="mt-1 text-[#6E675E]">
              Try a different cuisine or price.
            </Text>
          </View>
        )}
      </View>
      ):null}
    </Screen>
  );
}
