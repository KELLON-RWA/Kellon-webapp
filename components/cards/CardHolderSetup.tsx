"use client";

import type { Dispatch, SetStateAction } from "react";
import type { UseFormReturn } from "react-hook-form";
import { ArrowRight } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { ALL_SUPPORTED_COUNTRIES } from "@/lib/supported-countries";
import { cardsService, type CardProgram } from "@/services/api/cards";
import { SearchableCardSelect } from "./CardDisplay";

export const holderFormSchema = z.object({
  line1: z.string().trim().min(1, "Enter your street address."),
  city: z.string().trim().min(1, "Enter your city."),
  state: z.string().trim().min(1, "Enter your state or region."),
  zipCode: z.string().trim().min(1, "Enter your postal code.").refine((value) => /^[\p{L}\p{N}][\p{L}\p{N} -]{0,19}$/u.test(value), "Enter a valid postal code."),
  country: z.string().trim().regex(/^[A-Za-z]{2}$/, "Select a country."),
  phone: z.string().trim().min(1, "Enter your phone number.").refine((value) => !value || /^\+[1-9]\d{6,14}$/.test(value), "Use international format, for example +2348012345678."),
});
export type HolderFormValues = z.infer<typeof holderFormSchema>;

export const CARD_COUNTRY_STATES: Record<string, readonly string[]> = {
  NG: [
    "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue",
    "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu",
    "Federal Capital Territory", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano",
    "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger",
    "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba",
    "Yobe", "Zamfara",
  ],
};





type Props = { holder: CardProgram["holder"]; holderForm: UseFormReturn<HolderFormValues>; holderCountry: string; submitHolder: (values: HolderFormValues) => Promise<void>; program: CardProgram; programQuery: { refetch: () => Promise<unknown> }; kycProfileQuery: { isError: boolean }; busy: boolean; setBusy: Dispatch<SetStateAction<boolean>>; identityRequired: boolean; identityDetailsSaved: boolean; setIdentityDialogOpen: Dispatch<SetStateAction<boolean>> };
export function CardHolderSetup({ holder, holderForm, holderCountry, submitHolder, program, programQuery, kycProfileQuery, busy, setBusy, identityRequired, identityDetailsSaved, setIdentityDialogOpen }: Props) {
  const field = (name: "line1" | "city" | "state" | "zipCode", label: string) => (
    <FormField control={holderForm.control} name={name} render={({ field }) => (
      <FormItem>
        <FormLabel className="text-xs font-semibold text-gray-500 dark:text-gray-400">{label}</FormLabel>
        <FormControl><Input {...field} placeholder={label} className="h-12 rounded-2xl border-black/5 bg-gray-95 text-sm text-black placeholder:text-gray-400 focus-visible:ring-primary-70/20 dark:border-white/10 dark:bg-secondary-60 dark:text-white" /></FormControl>
        <FormMessage />
      </FormItem>
    )} />
  );


  return (
        <div className="w-full space-y-6 rounded-[32px] border border-slate-100 bg-white p-6 dark:border-white/10 dark:bg-secondary-50">
          {holder?.status === "PENDING" ? (
            <>
              <h2 className="text-lg font-bold text-cryptoNight dark:text-white">
                Verification in progress
              </h2>
              <p className="text-sm text-gray-30 dark:text-gray-40">
                {holder.verificationLink
                  ? "Finish the ID check to activate cards on your account."
                  : "We're checking your details with our card partner. This usually takes a few minutes."}
              </p>
              <div className="flex gap-2">
                {holder.verificationLink ? (
                  <Button
                    onClick={() =>
                      window.open(
                        holder.verificationLink!,
                        "_blank",
                        "noopener",
                      )
                    }
                  >
                    Continue verification
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    await cardsService.getHolder(true).catch(() => null);
                    await programQuery.refetch();
                    setBusy(false);
                  }}
                >
                  {busy ? "Checking status…" : "Check status"}
                </Button>
              </div>
            </>
          ) : (
            <>
              <h2 className="text-lg font-semibold text-cryptoNight dark:text-white">
                Set up your card account
              </h2>
              <p className="text-sm leading-relaxed text-gray-30 dark:text-gray-40">
                Add your residential address to start your cardholder verification.
              </p>
              {identityRequired ? (
                <div role="alert" className="space-y-3 rounded-xl border border-primary-70/25 bg-primary-70/5 p-4 dark:bg-primary-70/10">
                  <div>
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-cryptoNight dark:text-white">Identity verification required</p>
                      <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-300">Add your identity details to continue setting up your card. Your address will stay here while you do this.</p>
                    </div>
                  </div>
                  <Button type="button" variant="outline" size="action" className="rounded-xl border-gray-80 bg-transparent text-gray-30 shadow-none hover:bg-transparent hover:text-cryptoNight dark:border-white/10 dark:bg-transparent dark:text-gray-40 dark:hover:bg-transparent dark:hover:text-white" onClick={() => setIdentityDialogOpen(true)}>Add identity details <ArrowRight className="h-4 w-4" /></Button>
                </div>
              ) : identityDetailsSaved ? (
                <div role="status" className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 text-xs leading-relaxed text-emerald-700 dark:text-emerald-300">Identity details saved. Select Continue to try card setup again.</div>
              ) : null}
              {holder?.status === "REJECTED" ? (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-300">
                  Verification failed:{" "}
                  {holder.reason || "check your details and try again."}
                </div>
              ) : null}
              <Form {...holderForm}>
              <form onSubmit={holderForm.handleSubmit(submitHolder)} className="space-y-6" noValidate>
              <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  {field("line1", "Street address")}
                </div>
                {field("city", "City")}
                {CARD_COUNTRY_STATES[holderCountry] ? (
                  <FormField control={holderForm.control} name="state" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-gray-500 dark:text-gray-400">State</FormLabel>
                      <SearchableCardSelect value={field.value} onChange={field.onChange} onBlur={field.onBlur} placeholder="Select state" options={[
                        ...(field.value && !CARD_COUNTRY_STATES[holderCountry].includes(field.value) ? [{ value: field.value, label: field.value }] : []),
                        ...CARD_COUNTRY_STATES[holderCountry].map((state) => ({ value: state, label: state })),
                      ]} />
                      <FormMessage />
                    </FormItem>
                  )} />
                ) : field("state", "State")}
                {field("zipCode", "Postal code")}
                <FormField control={holderForm.control} name="country" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-gray-500 dark:text-gray-400">Country</FormLabel>
                    <SearchableCardSelect value={field.value} onBlur={field.onBlur} placeholder="Select country" onChange={(country) => { if (country !== field.value) holderForm.setValue("state", "", { shouldDirty: true, shouldValidate: true }); field.onChange(country); }} options={program.countries.map((country) => ({ value: country, label: ALL_SUPPORTED_COUNTRIES.find((item) => item.code === country)?.name ?? country }))} />
                    <FormMessage />
                  </FormItem>
                )} />
                <div className="sm:col-span-2">
                  <FormField control={holderForm.control} name="phone" render={({ field }) => <FormItem><FormLabel className="text-xs font-semibold text-gray-500 dark:text-gray-400">Phone number</FormLabel><FormControl><Input {...field} type="tel" autoComplete="tel" required placeholder="e.g. +2348012345678" className="h-12 rounded-2xl border-black/5 bg-gray-95 text-sm text-black placeholder:text-gray-400 focus-visible:ring-primary-70/20 dark:border-white/10 dark:bg-secondary-60 dark:text-white" /></FormControl><FormMessage />{kycProfileQuery.isError ? <p className="text-xs text-gray-500 dark:text-gray-400">Couldn’t load your profile phone number. You can enter it here.</p> : null}</FormItem>} />
                </div>
              </div>
              <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400">Your details are used to verify your cardholder account.</p>
              <Button type="submit" variant="flow" size="flow" disabled={busy}>
                {busy ? "Submitting…" : <>Continue <ArrowRight className="h-4 w-4" /></>}
              </Button>
              </form>
              </Form>
            </>
          )}
        </div>
  );
}
