'use client';
import React,{createContext,useContext,useEffect,useMemo,useState}from'react';
import{getAvailableVariantOptions,getDefaultVariantOption,getVariantPrice,useProducts,type ManagedProduct}from'@/context/ProductContext';
import type{SizeOption,ConcentrationOption}from'@/data/products';
type Raw={productId:string;size:SizeOption;concentration:ConcentrationOption;quantity:number};type Line=Raw&{key:string;product:ManagedProduct;unitPrice:number;lineTotal:number;isPreorder:boolean};
type Cart={items:Line[];itemCount:number;subtotal:number;cartOpen:boolean;setCartOpen:(v:boolean)=>void;addToCart:(id:string,size:SizeOption,concentration:ConcentrationOption,q?:number)=>Promise<boolean>;updateQuantity:(key:string,q:number)=>void;removeFromCart:(key:string)=>void;clearCart:()=>void};
const C=createContext<Cart|undefined>(undefined);const makeKey=(id:string,size:SizeOption,concentration:ConcentrationOption)=>`${id}__${size}__${concentration}`;
export function CartProvider({children}:{children:React.ReactNode}){const{activeProducts}=useProducts();const[raw,setRaw]=useState<Raw[]>([]);const[cartOpen,setCartOpen]=useState(false);useEffect(()=>{try{const s=localStorage.getItem('perfumestore-cart-v4');if(s)setRaw(JSON.parse(s))}catch{}},[]);useEffect(()=>{localStorage.setItem('perfumestore-cart-v4',JSON.stringify(raw))},[raw]);const items=useMemo(()=>raw.map(l=>{
  const p=activeProducts.find(x=>x.id===l.productId);
  if(!p)return null;
  const isPerfume=String(p.category||'perfumes').toLowerCase()==='perfumes';
  const available=isPerfume?getAvailableVariantOptions(p):[];
  const resolved=isPerfume
    ? (available.find(v=>v.size===l.size&&v.concentration===l.concentration)||getDefaultVariantOption(p))
    : null;
  const size=resolved?.size||l.size;
  const concentration=resolved?.concentration||l.concentration;
  const unitPrice=isPerfume?(resolved?.price||getVariantPrice(p,size,concentration)):getVariantPrice(p,size,concentration);
  return {...l,size,concentration,key:makeKey(l.productId,size,concentration),product:p,unitPrice,lineTotal:unitPrice*l.quantity,isPreorder:Number(p.stock||0)<=0}
}).filter(Boolean)as Line[],[raw,activeProducts]);const itemCount=items.reduce((s,i)=>s+i.quantity,0);const subtotal=items.reduce((s,i)=>s+i.lineTotal,0);useEffect(()=>{try{if(items.length===0)return;const log=JSON.parse(localStorage.getItem('exousia-abandoned-cart-log')||'[]');const snapshot={date:new Date().toISOString(),itemCount,subtotal,items:items.map(i=>({key:i.key,productId:i.productId,quantity:i.quantity,size:i.size,concentration:i.concentration,product:{name:i.product.name}}))};const next=[snapshot,...log].slice(0,20);localStorage.setItem('exousia-abandoned-cart-log',JSON.stringify(next));}catch{}},[itemCount,subtotal]);const addToCart=async(id:string,size:SizeOption,concentration:ConcentrationOption,q=1)=>{
  const product=activeProducts.find(p=>p.id===id);
  if(!product)return false;

  const isPerfume=String(product.category||'perfumes').toLowerCase()==='perfumes';
  const resolved=isPerfume
    ? (getAvailableVariantOptions(product).find(v=>v.size===size&&v.concentration===concentration)||getDefaultVariantOption(product))
    : null;
  const safeSize=resolved?.size||size;
  const safeConcentration=resolved?.concentration||concentration;
  if(isPerfume&&!resolved)return false;

  setRaw(cur=>{
    const e=cur.find(i=>makeKey(i.productId,i.size,i.concentration)===makeKey(id,safeSize,safeConcentration));
    return e
      ? cur.map(i=>makeKey(i.productId,i.size,i.concentration)===makeKey(id,safeSize,safeConcentration)?{...i,quantity:Math.min(i.quantity+q,99)}:i)
      : [...cur,{productId:id,size:safeSize,concentration:safeConcentration,quantity:q}]
  });
  setCartOpen(true);
  return true;
};const updateQuantity=(key:string,q:number)=>setRaw(cur=>q<=0?cur.filter(i=>makeKey(i.productId,i.size,i.concentration)!==key):cur.map(i=>makeKey(i.productId,i.size,i.concentration)===key?{...i,quantity:Math.min(q,99)}:i));const removeFromCart=(key:string)=>setRaw(cur=>cur.filter(i=>makeKey(i.productId,i.size,i.concentration)!==key));const clearCart=()=>setRaw([]);return <C.Provider value={{items,itemCount,subtotal,cartOpen,setCartOpen,addToCart,updateQuantity,removeFromCart,clearCart}}>{children}</C.Provider>}
export function useCart(){const c=useContext(C);if(!c)throw new Error('useCart must be used inside CartProvider');return c}
