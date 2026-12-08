import {ActivityIndicator,Text,View} from 'react-native';
import {ErrorMessage} from './ErrorMessage';
import {Button} from './ui';
import type {FriendlyError} from '../utils/errors';
export function AdminState({loading,error,empty,emptyTitle='Nothing here yet',emptyMessage='New records will appear here.',retry}:{loading:boolean;error:FriendlyError|null;empty:boolean;emptyTitle?:string;emptyMessage?:string;retry():void}){if(loading)return <View className="items-center py-12"><ActivityIndicator size="large" color="#EF6C00"/><Text className="mt-3 text-[#6E675E]">Loading...</Text></View>;if(error)return <View className="py-2"><ErrorMessage error={error}/><Button title="Retry" secondary onPress={retry}/></View>;if(empty)return <View className="items-center rounded-2xl bg-white px-6 py-10"><Text className="text-lg font-bold text-ink">{emptyTitle}</Text><Text className="mt-2 text-center text-sm text-[#6E675E]">{emptyMessage}</Text></View>;return null}
