import { Redirect } from 'expo-router';

export default function StoreRedirect() {
    return <Redirect href="/(drawer)/home?tab=Store" />;
}
