-- Installation-level draft legal configuration. No approval is inferred.
CREATE TABLE public.br_legal_profile (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  profile jsonb NOT NULL CHECK (jsonb_typeof(profile) = 'object'),
  updated_at bigint NOT NULL
);
