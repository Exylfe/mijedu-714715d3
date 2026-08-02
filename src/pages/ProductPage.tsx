import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Loader2, Store, Share2, ArrowLeft } from 'lucide-react';
import { shareProduct } from '@/lib/shareProduct';
import { useAuth } from '@/contexts/AuthContext';

interface PublicProduct {
  id: string;
  title: string;
  description: string | null;
  price: number;
  image_url: string | null;
  brand_name?: string | null;
  brand_logo_url?: string | null;
  discount_code?: string | null;
}

const ProductPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [product, setProduct] = useState<PublicProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!id) return;
    (async () => {
      setLoading(true);
      const { data } = await supabase
        .from('products')
        .select('id, title, description, price, image_url, user_id, discount_code')
        .eq('id', id)
        .eq('is_active', true)
        .maybeSingle();
      if (!data) { setNotFound(true); setLoading(false); return; }
      let brand_name: string | null = null;
      let brand_logo_url: string | null = null;
      if ((data as any).user_id) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('brand_name, brand_logo_url, nickname')
          .eq('user_id', (data as any).user_id)
          .maybeSingle();
        brand_name = (prof as any)?.brand_name || (prof as any)?.nickname || null;
        brand_logo_url = (prof as any)?.brand_logo_url || null;
      }
      setProduct({ ...data, brand_name, brand_logo_url } as PublicProduct);
      setLoading(false);
    })();
  }, [id]);

  useEffect(() => {
    if (product?.title) document.title = `${product.title} • Mijedu`;
  }, [product?.title]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (notFound || !product) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-4 p-6 text-center">
        <Store className="w-12 h-12 text-muted-foreground" />
        <p className="text-foreground font-medium">Product not found</p>
        <Button onClick={() => navigate('/')}>Go to Mijedu</Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-lg mx-auto">
        <div className="sticky top-0 z-10 bg-background/90 backdrop-blur-md border-b border-border px-4 py-3 flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)} className="h-9 w-9 rounded-xl">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <p className="font-semibold text-sm flex-1 truncate">{product.title}</p>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => shareProduct({ id: product.id, title: product.title, description: product.description })}
            className="h-9 w-9 rounded-xl"
            aria-label="Share product"
          >
            <Share2 className="w-5 h-5" />
          </Button>
        </div>

        <div className="aspect-square bg-muted/30 relative">
          {product.image_url ? (
            <img src={product.image_url} alt={product.title} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center"><Store className="w-20 h-20 text-muted-foreground" /></div>
          )}
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center gap-2">
            {product.brand_logo_url ? (
              <img src={product.brand_logo_url} alt={product.brand_name || ''} className="w-8 h-8 rounded-full object-cover" loading="lazy" />
            ) : (
              <Store className="w-6 h-6 text-primary" />
            )}
            <span className="text-sm font-medium">{product.brand_name || 'Mijedu Shop'}</span>
          </div>

          <h1 className="text-2xl font-bold text-foreground">{product.title}</h1>
          <p className="text-3xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
            MK {product.price.toLocaleString()}
          </p>

          {product.description && (
            <p className="text-muted-foreground leading-relaxed whitespace-pre-line">{product.description}</p>
          )}

          {!user && (
            <div className="rounded-xl bg-gradient-to-r from-primary/10 to-secondary/10 border border-primary/20 p-4 text-center space-y-3">
              <p className="text-sm">Join Mijedu to message the seller, see exclusive deals, and earn points.</p>
              <Button className="w-full" onClick={() => navigate('/auth')}>Sign up free</Button>
            </div>
          )}
          {user && (
            <Button className="w-full h-12" onClick={() => navigate('/market')}>Open in Marketplace</Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProductPage;
