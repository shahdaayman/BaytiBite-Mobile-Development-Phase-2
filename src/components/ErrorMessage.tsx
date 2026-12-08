import {Ionicons} from '@expo/vector-icons';
import {Text,View} from 'react-native';
import type {FriendlyError} from '../utils/errors';

export function ErrorMessage({error,className='mb-3'}:{error:FriendlyError;className?:string}) {
  return <View accessible accessibilityRole="alert" accessibilityLiveRegion="assertive" accessibilityLabel={`${error.title}. ${error.message}`} className={`${className} flex-row rounded-2xl bg-[#FFE8E3] p-3`}>
    <Ionicons name="warning-outline" size={20} color="#B42318" accessibilityElementsHidden />
    <View className="ml-2 flex-1">
      <Text className="font-bold text-[#8F1D18]">{error.title}</Text>
      <Text className="mt-0.5 text-sm leading-5 text-[#8F1D18]">{error.message}</Text>
    </View>
  </View>;
}
