import { LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { supabase } from './api.ts';
import { guest, setGuest } from './guest.ts';
import { Button } from './ui.tsx';

export function SignOut() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    return (
        <Button look="secondary" onClick={async () => {
            if (guest()) setGuest(null);
            else await supabase.auth.signOut();
            navigate('/app'); // so the next person does not land on this one's page
        }}><LogOut aria-hidden className="size-5" />{t('app.signOut')}</Button>
    );
}
