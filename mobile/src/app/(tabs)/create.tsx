import { Redirect } from 'expo-router';
/** Sekme butonu doğrudan /listing/new'e yönlendirir; bu ekran sadece rota yer tutucusudur. */
export default function CreateTab() {
  return <Redirect href="/listing/new" />;
}
