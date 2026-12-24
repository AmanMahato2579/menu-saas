import { LogOut } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata = {
  title: "Account Inactive - Qveyra",
};

export default function InactivePage() {
  return (
    <div className="min-h-screen bg-muted/40 flex flex-col items-center justify-center p-4">
      <div className="bg-card p-8 rounded-2xl shadow-xl max-w-md w-full text-center space-y-6">
        <div className="w-16 h-16 bg-[#FEE2E2] rounded-full flex items-center justify-center mx-auto mb-4">
          <span className="text-3xl">🔒</span>
        </div>
        
        <h1 className="text-2xl font-bold text-foreground">Account Inactive</h1>
        
        <p className="text-muted-foreground">
          Your restaurant account has been deactivated. Your digital menu is currently offline and cannot accept new orders.
        </p>
        
        <div className="bg-muted border border-[#DDD6FE] rounded-xl p-4 text-sm text-[#B45309]">
          Please contact the platform administrator to reactivate your account and resume services.
        </div>

        <div className="pt-4">
          <Link href="/api/auth/signout?callbackUrl=/login">
            <Button variant="outline" className="w-full flex items-center justify-center gap-2">
              <LogOut className="w-4 h-4" />
              Sign Out
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
