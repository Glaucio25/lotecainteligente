CREATE TABLE public.lotofacil_draws (
  number integer PRIMARY KEY,
  draw_date date,
  numbers smallint[] NOT NULL,
  prizes jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.lotofacil_draws TO anon, authenticated;
GRANT ALL ON public.lotofacil_draws TO service_role;
ALTER TABLE public.lotofacil_draws ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read lotofacil" ON public.lotofacil_draws FOR SELECT TO anon, authenticated USING (true);