import {ActivityIndicator,Text,View} from 'react-native';
import {Button} from './ui';
import {ErrorMessage} from './ErrorMessage';
import type {CatalogStatus} from '../utils/catalog';
import type {FriendlyError} from '../utils/errors';
export function CatalogState({status,error,retry,emptyTitle='No meals available'}:{status:CatalogStatus;error:FriendlyError|null;retry():void;emptyTitle?:string}){if(status==='loading'||status==='idle')return <View className="items-center py-20"><ActivityIndicator size="large" color="#EF6C00"/><Text className="mt-3 text-[#6E675E]">Loading homemade meals...</Text></View>;if(status==='error'&&error)return <View className="px-5 py-12"><ErrorMessage error={error}/><Button title="Retry" onPress={retry}/></View>;if(status==='empty')return <View className="items-center px-6 py-20"><Text className="text-lg font-bold text-ink">{emptyTitle}</Text><Text className="mt-2 text-center text-[#6E675E]">Please check back soon for new homemade meals.</Text></View>;return null}
