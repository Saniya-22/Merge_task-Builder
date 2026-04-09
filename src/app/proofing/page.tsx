import { ProofingCanvas } from "@/components/proofing/ProofingCanvas";

export const metadata = {
  title: "Virtual Proofing Engine | MergeTasks",
  description: "Upload an image to test the in-browser raster-to-vector engine.",
};

export default function ProofingPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Virtual Proofing Engine
          </h1>
          <p className="text-zinc-600 dark:text-zinc-400 mt-2 text-lg">
            This module tests the custom 100% in-browser Web Worker architecture
            for converting raster images to vectors, without sending artwork to
            the backend (Zero-Custody).
          </p>
        </div>

        <ProofingCanvas />

        <section className="rounded-xl border border-zinc-200 bg-zinc-50 p-6 dark:border-zinc-800 dark:bg-zinc-900/40">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            Compared to the BRD product vision
          </h2>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            This page is a <strong>local demo</strong> (canvas + Web Worker). A production virtual proofing
            engine still needs an imprint configurator, production raster→vector / DST output, DAM-backed
            artwork, and review workflows — see <code className="text-zinc-700 dark:text-zinc-300">STATUS.md</code>.
          </p>
        </section>
      </div>
    </div>
  );
}
