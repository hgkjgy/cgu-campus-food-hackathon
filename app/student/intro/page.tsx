import { redirect } from "next/navigation";

export default function StudentIntroPage() {
  redirect("/login?role=student");
}
