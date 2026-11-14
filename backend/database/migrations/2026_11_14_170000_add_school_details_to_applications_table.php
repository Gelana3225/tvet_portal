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
            // Primary School
            $table->string('primary_school_name', 255)->nullable()->after('qualification_level_id');
            $table->string('primary_school_start_year', 20)->nullable()->after('primary_school_name');
            $table->string('primary_school_end_year', 20)->nullable()->after('primary_school_start_year');
            $table->string('primary_school_woreda', 100)->nullable()->after('primary_school_end_year');
            $table->string('primary_school_kebele', 100)->nullable()->after('primary_school_woreda');

            // Secondary School
            $table->string('secondary_school_name', 255)->nullable()->after('primary_school_kebele');
            $table->string('secondary_school_start_year', 20)->nullable()->after('secondary_school_name');
            $table->string('secondary_school_end_year', 20)->nullable()->after('secondary_school_start_year');
            $table->string('secondary_school_woreda', 100)->nullable()->after('secondary_school_end_year');
            $table->string('secondary_school_kebele', 100)->nullable()->after('secondary_school_woreda');

            // Preparatory School
            $table->string('preparatory_school_name', 255)->nullable()->after('secondary_school_kebele');
            $table->string('preparatory_school_start_year', 20)->nullable()->after('preparatory_school_name');
            $table->string('preparatory_school_end_year', 20)->nullable()->after('preparatory_school_start_year');
            $table->string('preparatory_school_woreda', 100)->nullable()->after('preparatory_school_end_year');
            $table->string('preparatory_school_kebele', 100)->nullable()->after('preparatory_school_woreda');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('applications', function (Blueprint $table) {
            $table->dropColumn([
                'primary_school_name',
                'primary_school_start_year',
                'primary_school_end_year',
                'primary_school_woreda',
                'primary_school_kebele',
                'secondary_school_name',
                'secondary_school_start_year',
                'secondary_school_end_year',
                'secondary_school_woreda',
                'secondary_school_kebele',
                'preparatory_school_name',
                'preparatory_school_start_year',
                'preparatory_school_end_year',
                'preparatory_school_woreda',
                'preparatory_school_kebele',
            ]);
        });
    }
};

