import AppBar from "@/components/AppBar";

export default function LayoutWithAppBar({ children }: React.PropsWithChildren) {
  return (
    <div className="bg-background flex min-h-screen flex-col">
      <AppBar />
      {children}
    </div>
  );
}
