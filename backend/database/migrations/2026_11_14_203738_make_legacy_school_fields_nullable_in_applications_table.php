<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('applications', function (Blueprint $table) {
            $table->string('previous_school')->nullable()->default('Not Specified')->change();
            $table->string('highest_education_level', 100)->nullable()->default('Grade 10')->change();
            $table->integer('completion_year')->nullable()->change();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('applications', function (Blueprint $table) {
            $table->string('previous_school')->nullable(false)->change();
            $table->string('highest_education_level', 100)->nullable(false)->change();
            $table->integer('completion_year')->nullable(false)->change();
        });
    }
};
