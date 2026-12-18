import { Button } from '@/shared/ui';
import { logoutAction } from '../api/actions';

export function LogoutButton() {
  return (
    <form action={logoutAction}>
      <Button type="submit" variant="ghost" size="sm">
        로그아웃
      </Button>
    </form>
  );
}
