export default function PageHeader({ title, subtitle }) {
  return (
    <section className="bg-[#34D974] px-4 pt-8">
      <div className="mx-auto max-w-3xl pb-6 text-center">
        <h1 className="text-2xl font-black uppercase text-[#1F2437]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-[#1F2437]/70">{subtitle}</p>}
      </div>
    </section>
  );
}