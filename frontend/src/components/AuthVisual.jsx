import authVisual from '../assets/auth-visual.jpg';

const AuthVisual = () => (
  <aside className="hidden lg:block sticky top-0 h-screen p-5 xl:p-7">
    <div className="relative h-full w-full overflow-hidden rounded-[28px] border border-line bg-[radial-gradient(circle_at_88%_8%,rgba(216,155,106,0.30),transparent_42%),linear-gradient(180deg,#241b16_0%,#15100c_55%,#17120f_100%)] shadow-[0_30px_70px_-36px_rgba(24,18,14,0.55)]">
      <img
        src={authVisual}
        alt="Notes App dark editor preview with quick capture card and writing rhythm stats"
        className="absolute inset-0 h-full w-full object-contain"
      />
    </div>
  </aside>
);

export default AuthVisual;
