import { Sidebar } from "@src/features/layout/Sidebar";
import { DemoDevToolsProvider } from "@src/lib/devtools";
import { Outlet, RouterProvider } from "@src/lib/router";
import { routes } from "@src/routes";

function App() {
  return (
    <DemoDevToolsProvider>
      <div className="app">
        <RouterProvider routes={routes}>
          <Sidebar items={routes} />
          <div className="grow">
            <Outlet />
          </div>
        </RouterProvider>
      </div>
    </DemoDevToolsProvider>
  );
}

export default App;
